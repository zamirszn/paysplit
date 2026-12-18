import { timingSafeEqual } from "node:crypto";

import { env } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { handle } from "@/server/http/handler";
import { purgeUnprovisionedKycCiphertexts } from "@/server/jobs/kyc-purge";
import { getSplitService } from "@/server/services/splits";
import { getNotificationService } from "@/server/services/notifications";
import { getTransferService } from "@/server/services/transfers";
import { reprocessPendingEvents } from "@/server/webhooks/hepaid";
import {
  ProviderConfigurationError,
  UnauthorizedError,
} from "@/server/services/errors";

function bearerMatches(header: string | null, secret: string): boolean {
  if (!header?.startsWith("Bearer ")) return false;
  const provided = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

/**
 * Scheduler tick (GitHub Action, every 5 minutes):
 * 1. retry persisted-but-unprocessed webhook deliveries;
 * 2. auto-split confirmed credits that had no rules/KYC at credit time;
 * 3. submit held beneficiary transfers;
 * 4. reconcile in-flight/uncertain transfers before any retry;
 * 5. purge encrypted BVN/NIN ciphertext for stale approved users who never
 *    provisioned a salary account;
 * 6. emit the previous month's split summaries and send queued notification
 *    emails (skipped until SMTP is configured, so nothing is lost).
 */
export async function POST(request: Request): Promise<Response> {
  return handle(request, async () => {
    const secret = env().CRON_SECRET;
    if (!secret) throw new ProviderConfigurationError("The scheduler is not configured.");
    if (!bearerMatches(request.headers.get("authorization"), secret)) {
      throw new UnauthorizedError("Invalid scheduler credentials.");
    }

    const events = await reprocessPendingEvents(getDb(), 20);
    const executed = await getSplitService().runEligibleAutoSplits(20);
    const transfers = await getTransferService().processPending(10);
    const kycPurged = await purgeUnprovisionedKycCiphertexts(getDb(), {
      now: new Date(),
      limit: 100,
    });

    const notificationService = getNotificationService();
    const summaries = await notificationService.runMonthlySummaries(new Date(), 20);
    const notifications = env().SMTP_PASSWORD
      ? await notificationService.processEmails(20)
      : { sent: 0, failed: 0, skipped: true as const };

    return {
      events,
      executed,
      ...transfers,
      kycPurged: kycPurged.purged,
      summaries,
      notifications,
    };
  });
}
