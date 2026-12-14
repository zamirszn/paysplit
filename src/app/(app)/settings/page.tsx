export const instant = false;

import Link from "next/link";
import { CheckCircle2, Copy, ShieldCheck } from "lucide-react";

import { requirePageUser } from "@/server/auth/page-session";
import { getEligibility } from "@/server/services/eligibility";
import { getKycService } from "@/server/services/kyc";
import { getNotificationService } from "@/server/services/notifications";
import { getProfileService } from "@/server/services/profile";
import { getSalaryAccountService } from "@/server/services/salary-accounts";
import { getWalletService } from "@/server/services/wallets";
import { dateLabel, initials, naira } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { WalletMiniRow } from "@/components/app/wallet-card";
import {
  ChangePasswordForm,
  NotificationPreferencesForm,
  PersonalDetailsForm,
  SalaryPlanForm,
} from "@/components/features/settings-forms";
import { Button } from "@/components/ui/button";
import { getDb } from "@/server/db/client";


export default async function SettingsPage() {
  const user = await requirePageUser("/settings");
  const [profile, eligibility, kyc, preferences, salary, wallets] = await Promise.all([
    getProfileService().getProfile(user.id),
    getEligibility(getDb(), user.id),
    getKycService().getStatus(user.id),
    getNotificationService().getPreferences(user.id),
    getSalaryAccountService().getSalaryAccount(user.id),
    getWalletService().list(user.id),
  ]);

  const account = salary.account;

  return (
    <div>
      <PageHeader
        title="Profile & Setting"
        description="Your details, salary account, notifications and security."
      />

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <aside className="space-y-6">
          <section className="rounded-2xl border border-border bg-white p-5">
            <div className="flex items-center gap-4">
              <span className="grid size-16 place-items-center rounded-full bg-[#f1e6d7] text-xl font-semibold text-[#6b4f2a]">
                {initials(`${profile.firstName} ${profile.lastName}`) || "PS"}
              </span>
              <div>
                <h2 className="text-xl font-semibold">
                  {profile.firstName} {profile.lastName}
                </h2>
                <p className="text-xs text-muted-foreground">Member since {dateLabel(profile.createdAt)}</p>
              </div>
            </div>

            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Account ID</dt>
                <dd className="flex items-center gap-1 font-mono text-xs">
                  {profile.id.slice(0, 13)}…
                  <Copy className="size-3.5 text-gray-500" aria-hidden />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">KYC status</dt>
                <dd>
                  <StatusPill status={kyc.status} />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="text-xs">{profile.emailVerified ? "Verified" : "Not verified"}</dd>
              </div>
            </dl>

            {!eligibility.canUseFinancialFeatures ? (
              <div className="mt-4 rounded-lg bg-accent p-3 text-xs text-accent-foreground">
                <p className="font-medium">Finish onboarding to unlock money movement.</p>
                <Button asChild size="sm" className="mt-2">
                  <Link href="/onboarding">Continue onboarding</Link>
                </Button>
              </div>
            ) : (
              <p className="mt-4 flex items-center gap-1.5 rounded-lg bg-[#e9f8ec] px-3 py-2 text-xs text-[#0f7a1c]">
                <ShieldCheck className="size-4" aria-hidden /> Identity verified — all features unlocked.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-white p-5">
            <h2 className="text-sm font-medium">Salary account</h2>
            {account ? (
              <div className="mt-3 space-y-1 text-sm">
                <p className="font-mono text-lg">{account.accountNumber}</p>
                <p className="text-muted-foreground">{account.accountName}</p>
                <p className="text-muted-foreground">{account.bankName}</p>
                <p className="pt-1 text-xs text-muted-foreground">
                  Balance {naira(salary.balanceMinor)} · <StatusPill status={account.status} />
                </p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                Not created yet. Finish identity verification, then create it from the dashboard.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">Wallets</h2>
              <Link href="/destinations" className="text-xs font-medium text-primary hover:underline">View all</Link>
            </div>
            {wallets.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No wallets yet.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {wallets.slice(0, 4).map((wallet) => (
                  <WalletMiniRow key={wallet.id} wallet={wallet} />
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-white p-5 text-sm">
            <h2 className="font-medium">Here to help</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Questions about your account? Our support team is available around the clock.
            </p>
            <a href="mailto:support@paysplit.ng" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              Contact support <CheckCircle2 className="size-3.5" aria-hidden />
            </a>
          </section>
        </aside>

        <div className="space-y-6">
          <section className="rounded-2xl border border-border bg-white p-6">
            <h2 className="text-sm font-medium">Personal details</h2>
            <p className="mb-4 text-xs text-muted-foreground">
              Name and email are fixed after registration. Update your country and phone here.
            </p>
            <PersonalDetailsForm profile={profile} />
          </section>

          <section className="rounded-2xl border border-border bg-white p-6">
            <h2 className="text-sm font-medium">Salary income source</h2>
            <p className="mb-4 text-xs text-muted-foreground">
              Planning metadata only — PaySplit identifies salary from credits to your dedicated account.
            </p>
            <SalaryPlanForm expectedSalaryDay={profile.expectedSalaryDay} />
          </section>

          <section className="rounded-2xl border border-border bg-white p-6">
            <h2 className="text-sm font-medium">Notifications</h2>
            <p className="mb-3 text-xs text-muted-foreground">
              Email copies of in-app notices. Mandatory account and security notices are always sent.
            </p>
            <NotificationPreferencesForm initial={preferences} />
          </section>

          <section className="rounded-2xl border border-border bg-white p-6">
            <h2 className="text-sm font-medium">Security</h2>
            <p className="mb-4 text-xs text-muted-foreground">
              Changing your password signs out other sessions.
            </p>
            <ChangePasswordForm />
          </section>
        </div>
      </div>
    </div>
  );
}
