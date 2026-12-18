"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { createAuthClient } from "better-auth/react";
import { Eye, EyeOff, Loader2, ShieldAlert } from "lucide-react";

import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const authClient = createAuthClient();

export function AdminLoginForm() {
  const router = useRouter();
  const ids = {
    email: useId(),
    password: useId(),
    remember: useId(),
    error: useId(),
  };
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div>
      <div className="text-center">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-[#ebf6fe] px-3 py-1 text-xs font-medium text-[#0f324a]">
          <ShieldAlert className="size-3.5" aria-hidden />
          Admin console
        </p>
        <h1
          id="admin-login-heading"
          className="mt-3 text-[26px] font-semibold leading-tight tracking-[-0.02em] sm:text-[28px]"
        >
          Welcome back!
        </h1>
        <p className="mt-1.5 text-sm text-[#555653]">
          Please enter your details, to log in to your account
        </p>
      </div>

      <form
        className="mt-7"
        onSubmit={async (event) => {
          event.preventDefault();
          setPending(true);
          setError(null);
          try {
            const result = await authClient.signIn.email({ email, password, rememberMe: remember });
            if (result.error) {
              setError(result.error.message ?? "Could not sign you in. Check your details and try again.");
              return;
            }
            const me = await apiFetch<{ profile: { role: string } }>("/api/me");
            if (me.profile.role !== "admin") {
              await authClient.signOut();
              setError(
                "This account does not have administrator access. Customer accounts must use the customer sign in.",
              );
              return;
            }
            router.push("/admin");
            router.refresh();
          } catch {
            setError("Could not reach the server. Please try again.");
          } finally {
            setPending(false);
          }
        }}
      >
        <div>
          <Label htmlFor={ids.email} className="mb-1.5 block text-sm font-medium text-[#323232]">
            Email
          </Label>
          <Input
            id={ids.email}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Enter your email"
            required
            disabled={pending}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? ids.error : undefined}
            className="h-12 rounded-lg border-[#d7d7d7] px-4 text-[15px] sm:h-[60px]"
          />
        </div>

        <div className="mt-4">
          <Label htmlFor={ids.password} className="mb-1.5 block text-sm font-medium text-[#323232]">
            Password
          </Label>
          <div className="relative">
            <Input
              id={ids.password}
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••"
              required
              disabled={pending}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? ids.error : undefined}
              className="h-12 rounded-lg border-[#d7d7d7] px-4 pr-12 text-[15px] sm:h-[60px]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-md text-[#5f5f5f] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {showPassword ? (
                <EyeOff className="size-5" aria-hidden />
              ) : (
                <Eye className="size-5" aria-hidden />
              )}
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px]">
          <label
            htmlFor={ids.remember}
            className="flex min-h-11 cursor-pointer items-center gap-2 text-[#323232]"
          >
            <input
              id={ids.remember}
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="size-4 rounded border-[#c2c2c2] accent-[#2271a3]"
            />
            Remember for 30 days
          </label>
          <Link
            href="/forgot-password"
            className="inline-flex min-h-11 items-center rounded-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Forgot password
          </Link>
        </div>

        {error ? (
          <p
            id={ids.error}
            role="alert"
            className="mt-3 rounded-lg bg-[#fdecea] px-3 py-2.5 text-sm text-destructive"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-2 border-t border-border pt-5">
          <Button
            type="submit"
            className="h-12 w-full rounded-lg text-[15px] sm:h-[60px]"
            disabled={pending}
          >
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {pending ? "Signing in…" : "Confirm"}
          </Button>
        </div>
      </form>

      <p className="mt-5 text-center text-sm text-[#555653]">
        Customer account?{" "}
        <Link
          href="/login"
          className="rounded-sm font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Sign in here
        </Link>
      </p>
      <p className="mt-2 text-center text-xs text-[#555653]">
        Admin accounts are provisioned by the PaySplit operator.
      </p>
    </div>
  );
}
