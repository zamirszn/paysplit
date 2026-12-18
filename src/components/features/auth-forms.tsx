"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createAuthClient } from "better-auth/react";
import { CheckCircle2, Eye, EyeOff, Loader2, MailCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const authClient = createAuthClient();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const INPUT_CLASS =
  "h-12 rounded-lg border-[#d7d7d7] bg-white px-4 text-base text-[#171918] shadow-none placeholder:text-[#5f5f5f] focus-visible:border-[#2271a3] focus-visible:ring-[3px] focus-visible:ring-[#2271a3]/25 md:text-base sm:h-[60px] sm:rounded-xl aria-invalid:border-[#c93f2b] aria-invalid:ring-[#c93f2b]/20";

const LABEL_CLASS = "mb-1.5 block text-sm font-medium text-[#323232]";

const PRIMARY_BUTTON_CLASS =
  "h-12 w-full rounded-lg bg-primary text-base font-medium text-primary-foreground hover:bg-[#1c5f88] disabled:opacity-70 sm:h-[60px] sm:rounded-xl";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2271a3]";

function validateEmail(email: string): string | undefined {
  const trimmed = email.trim();
  if (!trimmed) return "Enter your email address.";
  if (!EMAIL_PATTERN.test(trimmed)) return "Enter a valid email address.";
  return undefined;
}

function validatePassword(password: string): string | undefined {
  if (password.length < 10) return "Use at least 10 characters.";
  if (password.length > 128) return "Use at most 128 characters.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return "Use at least one letter and one number.";
  }
  return undefined;
}

export function ResendVerificationForm({ initialEmail = "" }: { initialEmail?: string }) {
  const ids = { email: useId(), emailError: useId() };
  const onFile = initialEmail.trim();
  const [email, setEmail] = useState(initialEmail);
  const [editing, setEditing] = useState(!onFile);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  async function send(targetEmail: string) {
    if (pending) return;

    const validation = validateEmail(targetEmail);
    if (validation) {
      setEditing(true);
      setFieldError(validation);
      setMessage(null);
      setError(null);
      requestAnimationFrame(() => document.getElementById(ids.email)?.focus());
      return;
    }

    setFieldError(null);
    setMessage(null);
    setError(null);
    setPending(true);
    try {
      const result = await authClient.sendVerificationEmail({
        email: targetEmail.trim(),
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
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(email);
  }

  return (
    <form className="space-y-4" noValidate onSubmit={handleSubmit} aria-busy={pending}>
      {!editing ? (
        <p className="text-center text-sm leading-5 text-[#555653]">
          Didn’t get the email?{" "}
          <button
            type="button"
            disabled={pending}
            onClick={() => void send(email)}
            className={`inline-flex min-h-11 items-center align-middle font-medium text-primary underline underline-offset-4 hover:text-[#1c5f88] disabled:opacity-60 ${FOCUS_RING}`}
          >
            {pending ? "Sending…" : "Click to resend"}
          </button>
          .
        </p>
      ) : null}

      {editing ? (
        <div>
          <Label htmlFor={ids.email} className={LABEL_CLASS}>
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
              setFieldError(null);
              if (error) setError(null);
            }}
            placeholder="Enter your email"
            required
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={fieldError ? ids.emailError : undefined}
            className={INPUT_CLASS}
          />
          {fieldError ? (
            <p id={ids.emailError} className="mt-1.5 text-sm leading-5 text-destructive">
              {fieldError}
            </p>
          ) : null}
        </div>
      ) : null}

      {message ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-[#b9e6c0] bg-[#e9f8ec] px-4 py-3 text-sm leading-5 text-[#0b5d15]"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>{message}</p>
        </div>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-[#f2c4bc] bg-[#fdf2f0] px-4 py-3 text-sm leading-5 text-[#9b2c1d]"
        >
          {error}
        </p>
      ) : null}

      <Button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className={PRIMARY_BUTTON_CLASS}
      >
        {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
        Resend verification email
      </Button>
      <p role="status" className="sr-only">
        {pending ? "Sending verification email…" : ""}
      </p>

      {onFile ? (
        <p className="text-center">
          <button
            type="button"
            onClick={() => {
              setEditing((value) => !value);
              setFieldError(null);
              if (editing) setEmail(onFile);
            }}
            className={`inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline ${FOCUS_RING}`}
          >
            {editing ? "Use the email on file" : "Use a different email"}
          </button>
        </p>
      ) : null}

      <p className="hidden text-center text-sm leading-5 text-[#555653] sm:block">
        Already verified?{" "}
        <Link
          href="/login"
          className={`font-medium text-primary underline underline-offset-4 hover:text-[#1c5f88] ${FOCUS_RING}`}
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const ids = { email: useId(), error: useId() };
  const successHeadingRef = useRef<HTMLHeadingElement>(null);
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  useEffect(() => {
    if (sent) successHeadingRef.current?.focus();
  }, [sent]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const validation = validateEmail(email);
    setError(null);
    if (validation) {
      setFieldError(validation);
      document.getElementById(ids.email)?.focus();
      return;
    }
    setFieldError(null);
    setPending(true);
    try {
      const result = await authClient.requestPasswordReset({
        email: email.trim(),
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
  }

  if (sent) {
    return (
      <div className="text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-[#e9f8ec] text-[#0f7a1c]">
          <MailCheck className="size-7" aria-hidden />
        </span>
        <h2
          ref={successHeadingRef}
          tabIndex={-1}
          className={`mt-4 text-xl font-semibold tracking-[-0.02em] text-[#171918] ${FOCUS_RING}`}
        >
          Check your inbox
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#555653]">
          If an account exists for{" "}
          <span className="break-words font-medium text-[#171918]">{email.trim()}</span>, a reset link
          is on its way. The link expires in one hour.
        </p>
        <div className="mt-6 space-y-3">
          <Button asChild className={PRIMARY_BUTTON_CLASS}>
            <Link href="/login">Back to login</Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setSent(false);
              setEmail("");
            }}
            className="h-12 w-full rounded-lg border-[#d7d7d7] bg-white text-base font-medium text-[#171918] hover:bg-[#f5f5f5] sm:h-[60px] sm:rounded-xl"
          >
            Use a different email
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form className="space-y-4" noValidate onSubmit={handleSubmit} aria-busy={pending}>
      <div>
        <Label htmlFor={ids.email} className={LABEL_CLASS}>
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
            setFieldError(null);
            if (error) setError(null);
          }}
          required
          placeholder="Enter your email"
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? ids.error : undefined}
          className={INPUT_CLASS}
        />
        {fieldError ? (
          <p id={ids.error} className="mt-1.5 text-sm leading-5 text-destructive">
            {fieldError}
          </p>
        ) : null}
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-[#f2c4bc] bg-[#fdf2f0] px-4 py-3 text-sm leading-5 text-[#9b2c1d]"
        >
          {error}
        </p>
      ) : null}

      <Button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className={PRIMARY_BUTTON_CLASS}
      >
        {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
        Continue
      </Button>
      <p role="status" className="sr-only">
        {pending ? "Sending reset link…" : ""}
      </p>

      <p className="hidden text-center text-sm leading-5 text-[#555653] sm:block">
        <Link
          href="/login"
          className={`inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline ${FOCUS_RING}`}
        >
          Back to login
        </Link>
      </p>
    </form>
  );
}

type ResetField = "password" | "confirmPassword";
type ResetErrors = Partial<Record<ResetField, string>>;

export function ResetPasswordForm({ token }: { token: string }) {
  const ids = {
    password: useId(),
    passwordHint: useId(),
    passwordError: useId(),
    confirmPassword: useId(),
    confirmPasswordError: useId(),
  };
  const successHeadingRef = useRef<HTMLHeadingElement>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ResetErrors>({});

  useEffect(() => {
    if (done) successHeadingRef.current?.focus();
  }, [done]);

  function clearFieldError(field: ResetField) {
    setFieldErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    if (error) setError(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const validation: ResetErrors = {};
    const passwordError = validatePassword(password);
    if (passwordError) validation.password = passwordError;
    if (!confirmPassword) validation.confirmPassword = "Confirm your new password.";
    else if (confirmPassword !== password) validation.confirmPassword = "Passwords must match.";

    setFieldErrors(validation);
    setError(null);
    if (validation.password || validation.confirmPassword) {
      setError("Please fix the highlighted fields and try again.");
      document
        .getElementById(validation.password ? ids.password : ids.confirmPassword)
        ?.focus();
      return;
    }

    setPending(true);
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
  }

  if (!token) {
    return (
      <div className="space-y-4">
        <div
          role="alert"
          className="rounded-xl border border-[#f2c4bc] bg-[#fdf2f0] px-4 py-3 text-sm leading-5 text-[#9b2c1d]"
        >
          This reset link is missing or invalid. Request a new link to continue.
        </div>
        <Button asChild className={PRIMARY_BUTTON_CLASS}>
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
        <p className="hidden text-center text-sm leading-5 text-[#555653] sm:block">
          <Link
            href="/login"
            className={`inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline ${FOCUS_RING}`}
          >
            Back to login
          </Link>
        </p>
      </div>
    );
  }

  if (done) {
    return (
      <div className="text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-[#e9f8ec] text-[#0f7a1c]">
          <CheckCircle2 className="size-7" aria-hidden />
        </span>
        <h2
          ref={successHeadingRef}
          tabIndex={-1}
          className={`mt-4 text-xl font-semibold tracking-[-0.02em] text-[#171918] ${FOCUS_RING}`}
        >
          Password updated
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#555653]">
          Your password has been reset. Sign in with your new password — other sessions have been
          signed out.
        </p>
        <Button asChild className={`mt-6 ${PRIMARY_BUTTON_CLASS}`}>
          <Link href="/login">Go to login</Link>
        </Button>
      </div>
    );
  }

  return (
    <form className="space-y-4" noValidate onSubmit={handleSubmit} aria-busy={pending}>
      <div>
        <Label htmlFor={ids.password} className={LABEL_CLASS}>
          Password
        </Label>
        <div className="relative">
          <Input
            id={ids.password}
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              clearFieldError("password");
              if (confirmPassword) clearFieldError("confirmPassword");
            }}
            minLength={10}
            maxLength={128}
            autoComplete="new-password"
            required
            placeholder="Enter new password"
            aria-invalid={fieldErrors.password ? true : undefined}
            aria-describedby={
              fieldErrors.password
                ? `${ids.passwordHint} ${ids.passwordError}`
                : ids.passwordHint
            }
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
        <p id={ids.passwordHint} className="mt-1.5 text-sm leading-5 text-[#555653]">
          Use at least 10 characters with a letter and a number.
        </p>
        {fieldErrors.password ? (
          <p id={ids.passwordError} className="mt-1 text-sm leading-5 text-destructive">
            {fieldErrors.password}
          </p>
        ) : null}
      </div>

      <div>
        <Label htmlFor={ids.confirmPassword} className={LABEL_CLASS}>
          Confirm Password
        </Label>
        <div className="relative">
          <Input
            id={ids.confirmPassword}
            type={showConfirmPassword ? "text" : "password"}
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              clearFieldError("confirmPassword");
            }}
            minLength={10}
            maxLength={128}
            autoComplete="new-password"
            required
            placeholder="Re-enter your new password"
            aria-invalid={fieldErrors.confirmPassword ? true : undefined}
            aria-describedby={
              fieldErrors.confirmPassword ? ids.confirmPasswordError : undefined
            }
            className={`${INPUT_CLASS} pr-14`}
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword((value) => !value)}
            aria-label={
              showConfirmPassword ? "Hide confirmation password" : "Show confirmation password"
            }
            className={`absolute right-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-[#5f5f5f] transition-colors hover:text-[#171918] ${FOCUS_RING}`}
          >
            {showConfirmPassword ? (
              <EyeOff className="size-5" aria-hidden />
            ) : (
              <Eye className="size-5" aria-hidden />
            )}
          </button>
        </div>
        {fieldErrors.confirmPassword ? (
          <p
            id={ids.confirmPasswordError}
            className="mt-1.5 text-sm leading-5 text-destructive"
          >
            {fieldErrors.confirmPassword}
          </p>
        ) : null}
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-[#f2c4bc] bg-[#fdf2f0] px-4 py-3 text-sm leading-5 text-[#9b2c1d]"
        >
          {error}
        </p>
      ) : null}

      <Button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className={PRIMARY_BUTTON_CLASS}
      >
        {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
        Continue
      </Button>
      <p role="status" className="sr-only">
        {pending ? "Resetting password…" : ""}
      </p>

      <p className="hidden text-center text-sm leading-5 text-[#555653] sm:block">
        <Link
          href="/login"
          className={`inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline ${FOCUS_RING}`}
        >
          Back to login
        </Link>
      </p>
    </form>
  );
}
