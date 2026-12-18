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

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const INPUT_CLASS =
  "h-12 rounded-lg border-[#d7d7d7] bg-white px-4 text-base text-[#171918] shadow-none placeholder:text-[#5f5f5f] focus-visible:border-[#2271a3] focus-visible:ring-[3px] focus-visible:ring-[#2271a3]/25 md:text-base sm:h-[60px] sm:rounded-xl aria-invalid:border-[#c93f2b] aria-invalid:ring-[#c93f2b]/20";

const PRIMARY_BUTTON_CLASS =
  "h-12 w-full rounded-lg bg-primary text-base font-medium text-primary-foreground hover:bg-[#1c5f88] disabled:opacity-70 sm:h-[60px] sm:rounded-xl";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2271a3]";

type LoginField = "email" | "password";
type FieldErrors = Partial<Record<LoginField, string>>;

function validateLogin(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  const trimmed = email.trim();
  if (!trimmed) errors.email = "Enter your email address.";
  else if (!EMAIL_PATTERN.test(trimmed)) errors.email = "Enter a valid email address.";
  if (!password) errors.password = "Enter your password.";
  return errors;
}

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const ids = {
    email: useId(),
    emailError: useId(),
    password: useId(),
    passwordError: useId(),
    remember: useId(),
  };
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [needsVerification, setNeedsVerification] = useState(false);

  function clearFieldError(field: LoginField) {
    setFieldErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    if (error) setError(null);
    if (needsVerification) setNeedsVerification(false);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const validation = validateLogin(email, password);
    setFieldErrors(validation);
    setError(null);
    setNeedsVerification(false);

    if (validation.email || validation.password) {
      setError("Please fix the highlighted fields and try again.");
      if (validation.email) document.getElementById(ids.email)?.focus();
      else document.getElementById(ids.password)?.focus();
      return;
    }

    setPending(true);
    try {
      const result = await authClient.signIn.email({
        email: email.trim(),
        password,
        rememberMe: remember,
      });
      if (result.error) {
        const message = result.error.message ?? "Could not sign you in.";
        if (/verif/i.test(message)) setNeedsVerification(true);
        setError(message);
        return;
      }
      const destination = /^\/(?![/\\])[^\s]*$/.test(next) ? next : "/dashboard";
      router.push(destination);
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <div className="mb-6 flex justify-end sm:hidden">
        <p className="text-sm leading-5 text-[#323232]">
          Don&apos;t have an account?{" "}
          <Link
            href="/register"
            className={`font-medium text-primary underline-offset-4 hover:underline ${FOCUS_RING}`}
          >
            Sign Up
          </Link>
        </p>
      </div>

      <div className="text-center">
        <h1 className="text-2xl font-semibold leading-tight tracking-[-0.02em] text-[#171918]">
          Welcome back!
        </h1>
        <p className="mt-1.5 text-sm leading-5 text-[#555653]">
          <span className="sm:hidden">Enter your details, to log in to your account</span>
          <span className="hidden sm:inline">
            Please enter your details, to log in to your account
          </span>
        </p>
      </div>

      <form className="mt-6" noValidate onSubmit={handleSubmit} aria-busy={pending}>
        <div className="space-y-4">
          <div>
            <Label htmlFor={ids.email} className="mb-1.5 block text-sm font-medium text-[#323232]">
              Email
            </Label>
            <Input
              id={ids.email}
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                clearFieldError("email");
              }}
              placeholder="Enter your email"
              required
              aria-invalid={fieldErrors.email ? true : undefined}
              aria-describedby={fieldErrors.email ? ids.emailError : undefined}
              className={INPUT_CLASS}
            />
            {fieldErrors.email ? (
              <p id={ids.emailError} className="mt-1.5 text-sm leading-5 text-destructive">
                {fieldErrors.email}
              </p>
            ) : null}
          </div>

          <div>
            <Label htmlFor={ids.password} className="mb-1.5 block text-sm font-medium text-[#323232]">
              Password
            </Label>
            <div className="relative">
              <Input
                id={ids.password}
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  clearFieldError("password");
                }}
                placeholder="Enter your password"
                required
                aria-invalid={fieldErrors.password ? true : undefined}
                aria-describedby={fieldErrors.password ? ids.passwordError : undefined}
                className={`${INPUT_CLASS} pr-14`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className={`absolute right-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-[#5f5f5f] transition-colors hover:text-[#171918] ${FOCUS_RING}`}
              >
                {showPassword ? (
                  <EyeOff className="size-5" aria-hidden />
                ) : (
                  <Eye className="size-5" aria-hidden />
                )}
              </button>
            </div>
            {fieldErrors.password ? (
              <p id={ids.passwordError} className="mt-1.5 text-sm leading-5 text-destructive">
                {fieldErrors.password}
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-1 flex items-center justify-end sm:mt-4 sm:justify-between">
          <label
            htmlFor={ids.remember}
            className="hidden min-h-11 cursor-pointer select-none items-center gap-2.5 text-sm text-[#414141] sm:inline-flex"
          >
            <input
              id={ids.remember}
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className={`size-4 rounded border-[#c2c2c2] accent-[#2271a3] ${FOCUS_RING}`}
            />
            Remember for 30 days
          </label>
          <Link
            href="/forgot-password"
            className={`inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline ${FOCUS_RING}`}
          >
            Forgot password
          </Link>
        </div>

        {error ? (
          <div
            role="alert"
            className="mt-2 rounded-xl border border-[#f2c4bc] bg-[#fdf2f0] px-4 py-3 text-sm leading-5 text-[#9b2c1d]"
          >
            <p>{error}</p>
            {needsVerification ? (
              <Link
                href={`/verify-email?email=${encodeURIComponent(email.trim())}`}
                className={`mt-1 inline-flex min-h-9 items-center font-medium underline underline-offset-4 ${FOCUS_RING}`}
              >
                Resend the verification email
              </Link>
            ) : null}
          </div>
        ) : null}

        <div className="mt-4 sm:-mx-6 sm:mt-6 sm:border-t sm:border-[#e1e1e1] sm:px-6 sm:pt-6">
          <Button
            type="submit"
            disabled={pending}
            aria-busy={pending}
            className={PRIMARY_BUTTON_CLASS}
          >
            {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
            <span className="sm:hidden">Login</span>
            <span className="hidden sm:inline">Confirm</span>
          </Button>
          <p role="status" className="sr-only">
            {pending ? "Signing in…" : ""}
          </p>
          <p className="mt-4 hidden text-center text-sm leading-5 text-[#555653] sm:block">
            Don’t have an account?{" "}
            <Link
              href="/register"
              className={`font-medium text-primary underline underline-offset-4 hover:text-[#1c5f88] ${FOCUS_RING}`}
            >
              Create One
            </Link>
          </p>
        </div>
      </form>
    </div>
  );
}
