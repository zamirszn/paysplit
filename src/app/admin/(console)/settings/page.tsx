export const instant = false;

import { requirePageUser } from "@/server/auth/page-session";
import { initials } from "@/lib/format";
import { AdminPageHeader } from "@/components/features/admin-page-header";
import { AdminPasswordForm } from "@/components/features/admin-password-form";
import { AdminProfileForm } from "@/components/features/admin-profile-form";
import { AdminSignOutButton } from "@/components/features/admin-sign-out-button";

export default async function AdminSettingsPage() {
  const admin = await requirePageUser("/admin/settings");
  const fullName = `${admin.firstName || admin.name} ${admin.lastName || ""}`.trim();

  return (
    <div>
      <AdminPageHeader
        title="Setting"
        crumbs={[{ label: "Dashboard", href: "/admin" }, { label: "Setting" }]}
      />

      <div className="rounded-2xl border border-border bg-white p-4 sm:p-5">
        <div className="grid gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
          <aside
            aria-label="Admin account"
            className="flex flex-col rounded-2xl bg-gradient-to-b from-[#e8f4fe] to-[#fbfdff] p-5 sm:p-6"
          >
            <div className="flex items-center gap-4">
              <span
                className="grid size-20 shrink-0 place-items-center rounded-full bg-white text-2xl font-semibold text-primary shadow-[0_1px_2px_rgba(0,0,0,.06)]"
                aria-hidden
              >
                {initials(fullName) || "AD"}
              </span>
              <div className="min-w-0">
                <h2 className="break-words text-[22px] font-semibold leading-tight tracking-[-0.02em]">
                  {fullName}
                </h2>
                <p className="mt-0.5 text-sm text-[#555653]">Administrator</p>
              </div>
            </div>

            <dl className="mt-5 space-y-2.5 border-t border-white/80 pt-5 text-sm">
              <div className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-[#555653]">Account ID:</dt>
                <dd className="break-all text-right font-medium text-foreground">{admin.email}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-[#555653]">Role:</dt>
                <dd className="text-right font-medium text-foreground">Admin</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-[#555653]">Email status:</dt>
                <dd className="text-right font-medium text-foreground">
                  {admin.emailVerified ? "Verified" : "Unverified"}
                </dd>
              </div>
            </dl>

            <div className="mt-5">
              <AdminSignOutButton />
            </div>

            <p className="mt-4 rounded-xl bg-white/70 px-3 py-2.5 text-xs leading-relaxed text-[#555653]">
              Profile and password changes are written to the audit log. Customer accounts cannot
              access this console.
            </p>
          </aside>

          <div className="rounded-2xl bg-[#f9f9f9] p-4 sm:p-5">
            <section aria-labelledby="personal-details-heading">
              <h2 id="personal-details-heading" className="mb-3 text-lg font-medium">
                Personal details
              </h2>
              <div className="rounded-xl border border-border bg-white p-4 sm:p-5">
                <AdminProfileForm
                  initialFirstName={admin.firstName}
                  initialLastName={admin.lastName}
                  initialPhone={admin.phone}
                  email={admin.email}
                />
              </div>
            </section>

            <section aria-labelledby="security-heading" className="mt-6">
              <h2 id="security-heading" className="mb-3 text-lg font-medium">
                Security
              </h2>
              <div className="rounded-xl border border-border bg-white p-4 sm:p-5">
                <h3 className="text-[15px] font-medium">Password</h3>
                <p className="mt-0.5 text-[13px] text-[#555653]">
                  Changing your password signs out your other sessions.
                </p>
                <div className="mt-4">
                  <AdminPasswordForm />
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
