"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { createAuthClient } from "better-auth/react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const authClient = createAuthClient();

export function ResendVerificationForm({ initialEmail = "" }: { initialEmail?: string }) {
  const id = useId();
  const [email, setEmail] = useState(initialEmail);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setMessage(null);
        setError(null);
        try {
          const result = await authClient.sendVerificationEmail({
            email,
            callbackURL: `${window.location.origin}/dashboard`,
          });
          if (result.error) {
            setError(result.error.message ?? "Could not resend the email.");
            return;
          }
          setMessage("If that address needs verification, a new link is on its way.");
        } catch {
          setError("Could not reach the server. Please try again.");
        } finally {
          setPending(false);
        }
      }}
    >
      <div>
        <Label htmlFor={id} className="mb-1.5 block">Email</Label>
        <Input
          id={id}
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          required
        />
      </div>
      {message ? <p role="status" className="text-sm text-[#0f7a1c]">{message}</p> : null}
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Resend verification email
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Already verified? <Link href="/login" className="font-medium text-primary hover:underline">Sign in</Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const id = useId();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        try {
          const result = await authClient.requestPasswordReset({
            email,
            redirectTo: `${window.location.origin}/reset-password`,
          });
          if (result.error) {
            setError(result.error.message ?? "Could not send the reset email.");
            return;
          }
          setSent(true);
        } catch {
          setError("Could not reach the server. Please try again.");
        } finally {
          setPending(false);
        }
      }}
    >
      {sent ? (
        <p role="status" className="rounded-lg bg-[#e9f8ec] px-3 py-2 text-sm text-[#0f7a1c]">
          If an account exists for that email, a reset link is on its way.
        </p>
      ) : null}
      <div>
        <Label htmlFor={id} className="mb-1.5 block">Email</Label>
        <Input id={id} type="email" value={email} onChange={(event) => setEmail(event.target.value)} required placeholder="you@example.com" />
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Send reset link
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        <Link href="/login" className="font-medium text-primary hover:underline">Back to login</Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const id = useId();
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!token) {
    return (
      <p role="alert" className="rounded-lg bg-[#fdecea] px-3 py-2 text-sm text-destructive">
        This reset link is missing its token. Request a new one from the login page.
      </p>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        try {
          const result = await authClient.resetPassword({ newPassword: password, token });
          if (result.error) {
            setError(result.error.message ?? "Could not reset your password.");
            return;
          }
          setDone(true);
        } catch {
          setError("Could not reach the server. Please try again.");
        } finally {
          setPending(false);
        }
      }}
    >
      {done ? (
        <div className="text-center">
          <p className="text-sm text-[#0f7a1c]">Password updated. You can now sign in.</p>
          <Button asChild className="mt-4 w-full">
            <Link href="/login">Go to login</Link>
          </Button>
        </div>
      ) : (
        <>
          <div>
            <Label htmlFor={id} className="mb-1.5 block">New password</Label>
            <Input
              id={id}
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={10}
              autoComplete="new-password"
              required
            />
            <p className="mt-1 text-xs text-muted-foreground">At least 10 characters with a letter and a number.</p>
          </div>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            Reset password
          </Button>
        </>
      )}
    </form>
  );
}
