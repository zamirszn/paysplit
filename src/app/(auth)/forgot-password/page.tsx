export const instant = false;

import { ForgotPasswordForm } from "@/components/features/auth-forms";


export default function ForgotPasswordPage() {
  return (
    <div>
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Reset your password</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter your account email and we&apos;ll send a one-hour reset link.
        </p>
      </div>
      <div className="mt-6">
        <ForgotPasswordForm />
      </div>
    </div>
  );
}
