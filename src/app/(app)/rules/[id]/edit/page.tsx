export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { NotFoundError } from "@/server/services/errors";
import { requirePageUser } from "@/server/auth/page-session";
import { getBeneficiaryService } from "@/server/services/beneficiaries";
import { getRuleService } from "@/server/services/rules";
import { getWalletService } from "@/server/services/wallets";
import { minorToInput } from "@/lib/format";
import { StatusPill } from "@/components/app/status-pill";
import { RuleForm } from "@/components/features/rule-form";
import { RuleActions } from "@/components/features/rule-actions";

export default async function EditRulePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageUser("/rules");
  const { id } = await params;

  let rule;
  try {
    rule = await getRuleService().get(user.id, id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const [wallets, beneficiaries] = await Promise.all([
    getWalletService().list(user.id),
    getBeneficiaryService().list(user.id),
  ]);

  return (
    <div className="mx-auto w-full max-w-[678px]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/rules"
          className="inline-flex min-h-11 items-center gap-1 text-sm text-[#555653] transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <ArrowLeft className="size-4" aria-hidden /> Back to split rules
        </Link>
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#555653]">
          <StatusPill status={rule.status} />
          <span>
            {rule.destinationType === "WALLET" ? "Wallet" : "Beneficiary"}:{" "}
            <span className="font-medium text-foreground">{rule.destination.name}</span>
          </span>
        </div>
      </div>

      <RuleForm
        wallets={wallets}
        beneficiaries={beneficiaries}
        initial={{
          id: rule.id,
          name: rule.name,
          destinationType: rule.destinationType,
          walletId: rule.destinationType === "WALLET" ? rule.destination.id : wallets[0]?.id ?? "",
          beneficiaryId:
            rule.destinationType === "BENEFICIARY"
              ? rule.destination.id
              : beneficiaries[0]?.id ?? "",
          destinationLabel: rule.destination.name,
          method: rule.method,
          fixedValue: minorToInput(rule.fixedMinor),
          percentValue: rule.percentBps ? String(rule.percentBps / 100) : "",
          priority: rule.priority,
          status: rule.status,
        }}
      />

      <section className="mt-5 flex flex-col gap-4 rounded-2xl border border-border bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-medium">Rule Status</h2>
          <p className="mt-0.5 text-xs text-[#555653]">
            Pausing stops future splits but keeps history. Deleting frees the destination for a new
            rule.
          </p>
        </div>
        <div className="shrink-0">
          <RuleActions rule={rule} showEdit={false} />
        </div>
      </section>
    </div>
  );
}
