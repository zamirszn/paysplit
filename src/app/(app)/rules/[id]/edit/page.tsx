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
import { PageHeader } from "@/components/app/page-header";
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
    <div className="mx-auto max-w-2xl">
      <Link href="/rules" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Back to split rules
      </Link>

      <PageHeader
        title={rule.name}
        description={`${rule.destinationType === "WALLET" ? "Wallet" : "Beneficiary"}: ${rule.destination.name}`}
        action={<StatusPill status={rule.status} />}
      />

      <section className="rounded-2xl border border-border bg-white p-6">
        <RuleForm
          wallets={wallets}
          beneficiaries={beneficiaries}
          initial={{
            id: rule.id,
            name: rule.name,
            destinationType: rule.destinationType,
            walletId: rule.destinationType === "WALLET" ? rule.destination.id : wallets[0]?.id ?? "",
            beneficiaryId:
              rule.destinationType === "BENEFICIARY" ? rule.destination.id : beneficiaries[0]?.id ?? "",
            method: rule.method,
            fixedValue: minorToInput(rule.fixedMinor),
            percentValue: rule.percentBps ? String(rule.percentBps / 100) : "",
            priority: rule.priority,
            status: rule.status,
          }}
        />
      </section>

      <section className="mt-4 flex items-center justify-between rounded-2xl border border-border bg-white px-5 py-4">
        <div>
          <h2 className="text-sm font-medium">Rule status</h2>
          <p className="text-xs text-muted-foreground">
            Pausing stops future splits but keeps history. Deleting frees the destination for a new rule.
          </p>
        </div>
        <RuleActions rule={rule} />
      </section>
    </div>
  );
}
