export const instant = false;

import Link from "next/link";
import {
  ArrowRight,
  ChevronRight,
  Landmark,
  ShieldCheck,
} from "lucide-react";

import { requirePageUser } from "@/server/auth/page-session";
import { getDb } from "@/server/db/client";
import { getEligibility } from "@/server/services/eligibility";
import { getKycService } from "@/server/services/kyc";
import { getNotificationService } from "@/server/services/notifications";
import { getProfileService } from "@/server/services/profile";
import { getSalaryAccountService } from "@/server/services/salary-accounts";
import { getWalletService } from "@/server/services/wallets";
import { initials, naira } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { EmptyState } from "@/components/app/empty-state";
import {
  ChangePasswordForm,
  NotificationPreferencesForm,
  PersonalDetailsForm,
  SalaryPlanForm,
} from "@/components/features/settings-forms";
import { SettingsCopyButton } from "@/components/features/settings-copy-button";
import { SettingsDeviceManagement } from "@/components/features/settings-device-management";
import { SettingsWalletList } from "@/components/features/settings-wallet-list";
import { Button } from "@/components/ui/button";

const memberSinceFormatter = new Intl.DateTimeFormat("en-NG", {
  month: "long",
  year: "numeric",
  timeZone: "Africa/Lagos",
});

function memberSince(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : memberSinceFormatter.format(date);
}

const MOBILE_NAV: Array<{
  heading: string;
  links: Array<{ href: string; label: string }>;
}> = [
  {
    heading: "Main",
    links: [
      { href: "#account-details", label: "Account Details" },
      { href: "#personal-details", label: "Personal Details" },
      { href: "#salary-income", label: "Salary Income Source" },
      { href: "#notification-preference", label: "Notification Preference" },
    ],
  },
  {
    heading: "Security",
    links: [
      { href: "#change-password", label: "Change Password" },
      { href: "#device-management", label: "Device Management" },
    ],
  },
];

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
  const accountNumber = account?.accountNumber ?? null;

  return (
    <div>
      <PageHeader
        title="Profile & Setting"
        crumbs={[{ label: "Profile & Setting" }]}
      />

      <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
        <aside className="space-y-5">
          <section className="overflow-hidden rounded-2xl border border-border bg-white">
            <div className="bg-gradient-to-b from-[#ebf6fe] via-[#f4fafe] to-white p-5">
              <div className="flex items-center gap-4">
                <span className="grid size-16 shrink-0 place-items-center rounded-full bg-[#f1e6d7] text-xl font-semibold text-[#6b4f2a] sm:size-20 sm:text-2xl">
                  {initials(`${profile.firstName} ${profile.lastName}`) || "PS"}
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-xl font-semibold tracking-[-0.02em] sm:text-2xl">
                    {profile.firstName} {profile.lastName}
                  </h2>
                  <div className="mt-1.5">
                    <StatusPill status={kyc.status} />
                  </div>
                </div>
              </div>

              <dl className="mt-5 space-y-2 border-t border-black/5 pt-4 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#555653]">Account ID:</dt>
                  <dd className="flex min-w-0 items-center gap-0.5 font-mono text-xs text-foreground">
                    <span title={profile.id} className="truncate">
                      {profile.id.slice(0, 13)}…
                    </span>
                    <SettingsCopyButton value={profile.id} label="Copy account ID" />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#555653]">Member since:</dt>
                  <dd className="font-medium text-foreground">{memberSince(profile.createdAt)}</dd>
                </div>
              </dl>
            </div>

            {!eligibility.canUseFinancialFeatures ? (
              <div className="border-t border-border p-4">
                <p className="text-xs font-medium text-foreground">
                  Finish onboarding to unlock money movement.
                </p>
                <Button asChild size="sm" className="mt-2 h-11">
                  <Link href="/onboarding">Continue onboarding</Link>
                </Button>
              </div>
            ) : (
              <div className="border-t border-border px-5 py-3">
                <p className="flex items-center gap-1.5 text-xs text-[#0f7a1c]">
                  <ShieldCheck className="size-4 shrink-0" aria-hidden />
                  Identity verified — all features unlocked.
                </p>
              </div>
            )}
          </section>

          <nav
            aria-label="Settings sections"
            className="rounded-2xl border border-border bg-white p-2 lg:hidden"
          >
            {MOBILE_NAV.map((group) => (
              <div key={group.heading} className="py-1">
                <p className="px-3 pb-1 pt-2 text-xs font-medium text-[#555653]">
                  {group.heading}
                </p>
                <ul className="divide-y divide-border">
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="flex min-h-12 items-center justify-between gap-3 rounded-lg px-3 text-sm font-medium text-foreground transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        {link.label}
                        <ChevronRight className="size-4 text-[#555653]" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>

          <section
            id="account-details"
            className="scroll-mt-24 rounded-2xl border border-border bg-white p-4 sm:p-5"
          >
            <h2 className="text-base font-medium text-foreground">Account Details</h2>
            {account ? (
              <div className="mt-3 overflow-hidden rounded-xl border border-border">
                <div className="bg-gradient-to-b from-[#ebf6fe] to-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-[#555653]">Account Number:</p>
                    {accountNumber ? (
                      <SettingsCopyButton
                        value={accountNumber}
                        label="Copy account number"
                        className="-my-2"
                      />
                    ) : null}
                  </div>
                  <p className="mt-1 break-all font-mono text-2xl font-semibold tracking-[-0.02em] text-foreground sm:text-[28px]">
                    {accountNumber ?? "Pending"}
                  </p>
                </div>
                <dl className="space-y-3 border-t border-border p-4 text-sm">
                  <div>
                    <dt className="text-xs text-[#555653]">Account Name:</dt>
                    <dd className="mt-0.5 font-medium text-foreground">
                      {account.accountName ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#555653]">Bank Name:</dt>
                    <dd className="mt-0.5 font-medium text-foreground">
                      {account.bankName ?? "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
                    <dt className="text-xs text-[#555653]">Balance</dt>
                    <dd className="text-sm font-semibold text-foreground">
                      {naira(salary.balanceMinor, salary.currency)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-xs text-[#555653]">Status</dt>
                    <dd>
                      <StatusPill status={account.status} />
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              <div className="mt-3">
                <EmptyState
                  icon={Landmark}
                  title="No salary account yet"
                  description="Finish identity verification, then create your dedicated salary account from the dashboard."
                  action={
                    <Button asChild size="sm" variant="outline" className="h-11">
                      <Link href={eligibility.canUseFinancialFeatures ? "/dashboard" : "/onboarding"}>
                        {eligibility.canUseFinancialFeatures
                          ? "Go to dashboard"
                          : "Continue onboarding"}
                      </Link>
                    </Button>
                  }
                />
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-medium text-foreground">Wallets</h2>
              <Link
                href="/destinations"
                className="inline-flex min-h-11 items-center text-xs font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                View all
              </Link>
            </div>
            <SettingsWalletList wallets={wallets.slice(0, 4)} />
          </section>

          <section className="rounded-2xl border border-border bg-white p-4 text-sm sm:p-5">
            <h2 className="text-base font-medium text-foreground">Here to help</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#555653]">
              Questions about your account? Our support team is available around the clock.
            </p>
            <a
              href="mailto:support@paysplit.ng"
              className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Contact support <ArrowRight className="size-3.5" aria-hidden />
            </a>
          </section>
        </aside>

        <div className="space-y-6">
          <section
            id="personal-details"
            className="scroll-mt-24 rounded-2xl border border-border bg-white p-5 sm:p-6"
          >
            <h2 className="text-base font-medium text-foreground">Personal details</h2>
            <p className="mb-4 mt-1 text-xs text-[#555653]">
              Update your phone number and country. First name, last name and email are fixed
              after registration.
            </p>
            <PersonalDetailsForm profile={profile} />
          </section>

          <section
            id="salary-income"
            className="scroll-mt-24 rounded-2xl border border-border bg-white p-5 sm:p-6"
          >
            <h2 className="text-base font-medium text-foreground">Salary Income Source</h2>
            <p className="mb-4 mt-1 text-xs text-[#555653]">
              Planning metadata only. PaySplit identifies salary credits from your dedicated
              salary account.
            </p>
            <SalaryPlanForm expectedSalaryDay={profile.expectedSalaryDay} />
          </section>

          <section
            id="notification-preference"
            className="scroll-mt-24 rounded-2xl border border-border bg-white p-5 sm:p-6"
          >
            <h2 className="text-base font-medium text-foreground">Notifications</h2>
            <p className="mb-3 mt-1 text-xs text-[#555653]">
              Choose which updates reach you by email. Mandatory account and security notices are
              always sent.
            </p>
            <NotificationPreferencesForm initial={preferences} />
          </section>

          <section
            id="change-password"
            className="scroll-mt-24 rounded-2xl border border-border bg-white p-5 sm:p-6"
          >
            <h2 className="text-base font-medium text-foreground">Security</h2>
            <p className="mb-4 mt-1 text-xs text-[#555653]">
              Keep your account secure. Password changes revoke other sessions.
            </p>
            <ChangePasswordForm />
          </section>

          <section
            id="device-management"
            className="scroll-mt-24 rounded-2xl border border-border bg-white p-5 sm:p-6"
          >
            <h2 className="text-base font-medium text-foreground">Device Management</h2>
            <p className="mb-4 mt-1 text-xs text-[#555653]">
              Devices currently signed in to your PaySplit account. Sign out any device you no
              longer use.
            </p>
            <SettingsDeviceManagement />
          </section>
        </div>
      </div>
    </div>
  );
}
