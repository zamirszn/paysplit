export const instant = false;

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { getDb } from "@/server/db/client";
import { requirePageUser } from "@/server/auth/page-session";
import { getBeneficiaryService } from "@/server/services/beneficiaries";
import { getEligibility } from "@/server/services/eligibility";
import { getWalletService } from "@/server/services/wallets";
import { RuleForm } from "@/components/features/rule-form";

export default async function NewRulePage() {
  const user = await requirePageUser("/rules/new");
  const [wallets, beneficiaries, eligibility] = await Promise.all([
    getWalletService().list(user.id),
    getBeneficiaryService().list(user.id),
    getEligibility(getDb(), user.id),
  ]);

  return (
    <div className="mx-auto w-full max-w-[678px]">
      <nav aria-label="Breadcrumb" className="mb-4">
        <Link
          href="/rules"
          className="inline-flex min-h-11 items-center gap-1 text-sm text-[#555653] transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <ArrowLeft className="size-4" aria-hidden /> Back to split rules
        </Link>
      </nav>
      <RuleForm
        wallets={wallets}
        beneficiaries={beneficiaries}
        canActivate={eligibility.canUseFinancialFeatures}
        activationNextHref={!eligibility.emailVerified ? "/verify-email" : "/onboarding"}
      />
    </div>
  );
}
