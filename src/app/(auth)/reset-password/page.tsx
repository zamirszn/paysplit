export const instant = false;

import { ResetPasswordForm } from "@/components/features/auth-forms";


export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return (
    <div>
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Choose a new password</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          This signs out other sessions on your account.
        </p>
      </div>
      <div className="mt-6">
        <ResetPasswordForm token={token ?? ""} />
      </div>
    </div>
  );
}
