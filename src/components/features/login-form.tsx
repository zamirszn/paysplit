"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { createAuthClient } from "better-auth/react";
import { Eye, EyeOff, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const authClient = createAuthClient();

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const ids = { email: useId(), password: useId(), remember: useId() };
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);

  return (
    <div>
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Welcome back!</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter your details to log in to your account.
        </p>
      </div>

      <form
        className="mt-6 space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setPending(true);
          setError(null);
          setNeedsVerification(false);
          try {
            const result = await authClient.signIn.email({
              email,
              password,
              rememberMe: remember,
            });
            if (result.error) {
              const message = result.error.message ?? "Could not sign you in.";
              if (/verif/i.test(message)) setNeedsVerification(true);
              setError(message);
              return;
            }
            router.push(next.startsWith("/") ? next : "/dashboard");
            router.refresh();
          } catch {
            setError("Could not reach the server. Please try again.");
          } finally {
            setPending(false);
          }
        }}
      >
        <div>
          <Label htmlFor={ids.email} className="mb-1.5 block">Email</Label>
          <Input
            id={ids.email}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Enter your email"
            required
          />
        </div>

        <div>
          <Label htmlFor={ids.password} className="mb-1.5 block">Password</Label>
          <div className="relative">
            <Input
              id={ids.password}
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              required
              className="pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded text-gray-500 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-sm">
          <label htmlFor={ids.remember} className="flex items-center gap-2 text-[#5f5f5f]">
            <input
              id={ids.remember}
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="size-4 rounded border-border accent-[#33a7f5]"
            />
            Remember for 30 days
          </label>
          <Link href="/forgot-password" className="font-medium text-primary hover:underline">
            Forgot password?
          </Link>
        </div>

        {error ? (
          <div role="alert" className="rounded-lg bg-[#fdecea] px-3 py-2 text-sm text-destructive">
            <p>{error}</p>
            {needsVerification ? (
              <Link href={`/verify-email?email=${encodeURIComponent(email)}`} className="mt-1 inline-block font-medium underline">
                Resend the verification email
              </Link>
            ) : null}
          </div>
        ) : null}

        <Button type="submit" className="w-full" size="lg" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Confirm
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-[#5f5f5f]">
        Don&apos;t have an account?{" "}
        <Link href="/register" className="font-medium text-primary underline-offset-2 hover:underline">
          Create one
        </Link>
      </p>
    </div>
  );
}
