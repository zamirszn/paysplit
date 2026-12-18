import { z } from "zod";

import { env } from "@/server/config/env";
import { handle } from "@/server/http/handler";
import { getLogger } from "@/server/logging/logger";
import {
  ProviderConfigurationError,
  UnauthorizedError,
  ValidationError,
} from "@/server/services/errors";
import { verifyHePaidSignature } from "@/server/webhooks/hepaid-signature";
import {
  persistProviderEvent,
  processProviderEvent,
} from "@/server/webhooks/hepaid";
import { getDb } from "@/server/db/client";

const MAX_BODY_BYTES = 1_000_000;

const envelopeSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
});

/**
 * HePaid webhook receiver. Verifies the signature over the raw bytes, persists
 * the delivery exactly once, then processes it idempotently. Returning 5xx asks
 * the provider to retry; 2xx stops retries.
 */
export async function POST(request: Request): Promise<Response> {
  return handle(request, async () => {
    const secret = env().HEPAID_WEBHOOK_SECRET;
    if (!secret) {
      throw new ProviderConfigurationError("Webhooks are not configured yet.");
    }

    // Reject oversized bodies before buffering them into memory.
    const contentLength = request.headers.get("content-length");
    if (contentLength !== null) {
      if (!/^\d+$/.test(contentLength.trim())) {
        throw new ValidationError("Invalid Content-Length header.");
      }
      if (Number(contentLength) > MAX_BODY_BYTES) {
        throw new ValidationError("Webhook body is too large.");
      }
    }

    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
      throw new ValidationError("Webhook body is too large.");
    }

    const signature = request.headers.get("hepaid-signature");
    if (!verifyHePaidSignature(rawBody, signature, secret)) {
      getLogger().warn({ provider: "hepaid" }, "webhook signature rejected");
      throw new UnauthorizedError("Invalid webhook signature.");
    }

    const parsed = envelopeSchema.safeParse(safeJson(rawBody));
    if (!parsed.success) {
      throw new ValidationError("Webhook payload is invalid.");
    }

    const { event, duplicate } = await persistProviderEvent(getDb(), {
      providerEventId: parsed.data.id,
      eventType: parsed.data.type,
      rawBody,
      signatureValid: true,
    });

    if (!duplicate || !event.processedAt) {
      await processProviderEvent(getDb(), event.id);
    }

    return { received: true, duplicate };
  });
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    throw new ValidationError("Webhook body must be valid JSON.");
  }
}
