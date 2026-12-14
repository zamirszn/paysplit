export const instant = false;

import { requirePageUser } from "@/server/auth/page-session";
import { PageHeader } from "@/components/app/page-header";
import { AdminProfileForm } from "@/components/features/admin-profile-form";
import { ChangePasswordForm } from "@/components/features/settings-forms";

export default async function AdminSettingsPage() {
  const admin = await requirePageUser("/admin/settings");

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Admin settings"
        description="Your administrator profile and password. Changes are recorded in the audit log."
      />

      <section className="rounded-2xl border border-border bg-white p-6">
        <h2 className="text-sm font-medium">Profile</h2>
        <p className="mb-4 text-xs text-muted-foreground">
          Name and phone changes are audit-logged. Email is managed by the authentication service.
        </p>
        <AdminProfileForm
          initialFirstName={admin.firstName}
          initialLastName={admin.lastName}
          initialPhone={admin.phone}
          email={admin.email}
        />
      </section>

      <section className="mt-6 rounded-2xl border border-border bg-white p-6">
        <h2 className="text-sm font-medium">Security</h2>
        <p className="mb-4 text-xs text-muted-foreground">
          Changing the password signs out your other sessions.
        </p>
        <ChangePasswordForm />
      </section>
    </div>
  );
}
