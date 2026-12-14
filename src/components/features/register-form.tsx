"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";

import { apiFetch, errorMessage, firstFieldError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function RegisterForm() {
  const ids = {
    first: useId(),
    last: useId(),
    email: useId(),
    password: useId(),
    confirm: useId(),
  };
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (submitted) {
    return (
      <div className="text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-[#e9f8ec] text-[#0f7a1c]">
          <CheckCircle2 className="size-7" aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-[-0.02em]">Check your email</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          We sent a verification link to <span className="font-medium text-foreground">{email}</span>.
          Open it to activate your account, then sign in.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button asChild>
            <Link href={`/verify-email?email=${encodeURIComponent(email)}`}>Resend email</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/login">Go to login</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Create an account</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Start splitting your salary in minutes.
        </p>
      </div>

      <form
        className="mt-6 space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setPending(true);
          setError(null);
          try {
            await apiFetch("/api/auth/register", {
              method: "POST",
              body: JSON.stringify({ firstName, lastName, email, password, confirmPassword }),
            });
            setSubmitted(true);
          } catch (cause) {
            setError(
              firstFieldError(cause, "password") ??
                firstFieldError(cause, "confirmPassword") ??
                firstFieldError(cause, "email") ??
                errorMessage(cause),
            );
          } finally {
            setPending(false);
          }
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor={ids.first} className="mb-1.5 block">First name</Label>
            <Input id={ids.first} value={firstName} onChange={(event) => setFirstName(event.target.value)} autoComplete="given-name" required maxLength={50} />
          </div>
          <div>
            <Label htmlFor={ids.last} className="mb-1.5 block">Last name</Label>
            <Input id={ids.last} value={lastName} onChange={(event) => setLastName(event.target.value)} autoComplete="family-name" required maxLength={50} />
          </div>
        </div>

        <div>
          <Label htmlFor={ids.email} className="mb-1.5 block">Email</Label>
          <Input id={ids.email} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" required />
        </div>

        <div>
          <Label htmlFor={ids.password} className="mb-1.5 block">Password</Label>
          <Input
            id={ids.password}
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            minLength={10}
            required
            placeholder="At least 10 characters"
          />
          <p className="mt-1 text-xs text-muted-foreground">Use at least 10 characters with a letter and a number.</p>
        </div>

        <div>
          <Label htmlFor={ids.confirm} className="mb-1.5 block">Confirm password</Label>
          <Input
            id={ids.confirm}
            type="password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            autoComplete="new-password"
            minLength={10}
            required
          />
        </div>

        {error ? (
          <p role="alert" className="rounded-lg bg-[#fdecea] px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <Button type="submit" className="w-full" size="lg" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Create account
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-[#5f5f5f]">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary underline-offset-2 hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
