export const instant = false;

import { ResendVerificationForm } from "@/components/features/auth-forms";


export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const { email } = await searchParams;

  return (
    <div>
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Verify your email</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          We sent a verification link when you registered. Open it to activate your account.
          Links expire after one hour.
        </p>
      </div>
      <div className="mt-6">
        <ResendVerificationForm initialEmail={email ?? ""} />
      </div>
    </div>
  );
}
