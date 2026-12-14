export const instant = false;

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { requirePageUser } from "@/server/auth/page-session";
import { getBeneficiaryService } from "@/server/services/beneficiaries";
import { getWalletService } from "@/server/services/wallets";
import { PageHeader } from "@/components/app/page-header";
import { RuleForm } from "@/components/features/rule-form";


export default async function NewRulePage() {
  const user = await requirePageUser("/rules/new");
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
        title="Create split rule"
        description="Choose where part of your salary should go on payday. Rules can be a fixed amount or a percentage."
      />
      <section className="rounded-2xl border border-border bg-white p-6">
        <RuleForm wallets={wallets} beneficiaries={beneficiaries} />
      </section>
    </div>
  );
}
