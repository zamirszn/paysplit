"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, Check, Eye, EyeOff, Loader2, Star } from "lucide-react";

import { apiFetch, errorMessage, firstFieldError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const INPUT_CLASS =
  "h-12 rounded-lg border-[#d7d7d7] bg-white px-4 text-base text-[#171918] shadow-none placeholder:text-[#5f5f5f] focus-visible:border-[#2271a3] focus-visible:ring-[3px] focus-visible:ring-[#2271a3]/25 md:text-base sm:h-[60px] sm:rounded-xl aria-invalid:border-[#c93f2b] aria-invalid:ring-[#c93f2b]/20";

const LABEL_CLASS = "mb-1.5 block text-sm font-medium text-[#323232]";

const PRIMARY_BUTTON_CLASS =
  "h-12 w-full rounded-lg bg-primary text-base font-medium text-primary-foreground hover:bg-[#1c5f88] disabled:opacity-70 sm:h-[60px] sm:rounded-xl";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2271a3]";

type RegisterField = "firstName" | "lastName" | "email" | "password" | "confirmPassword";
type FieldErrors = Partial<Record<RegisterField, string>>;

const FIELD_ORDER: RegisterField[] = ["firstName", "lastName", "email", "password", "confirmPassword"];

function validateRegistration(values: {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): FieldErrors {
  const errors: FieldErrors = {};

  if (!values.firstName.trim()) errors.firstName = "Enter your first name.";
  else if (values.firstName.trim().length > 50) errors.firstName = "First name must be 50 characters or fewer.";

  if (!values.lastName.trim()) errors.lastName = "Enter your last name.";
  else if (values.lastName.trim().length > 50) errors.lastName = "Last name must be 50 characters or fewer.";

  const email = values.email.trim();
  if (!email) errors.email = "Enter your email address.";
  else if (!EMAIL_PATTERN.test(email)) errors.email = "Enter a valid email address.";

  if (values.password.length < 10) errors.password = "Use at least 10 characters.";
  else if (values.password.length > 128) errors.password = "Use at most 128 characters.";
  else if (!/[A-Za-z]/.test(values.password) || !/\d/.test(values.password)) {
    errors.password = "Use at least one letter and one number.";
  }

  if (!values.confirmPassword) errors.confirmPassword = "Confirm your password.";
  else if (values.confirmPassword !== values.password) errors.confirmPassword = "Passwords must match.";

  return errors;
}

function focusFirstError(errors: FieldErrors, ids: Record<RegisterField, string>) {
  const first = FIELD_ORDER.find((field) => errors[field]);
  if (first) document.getElementById(ids[first])?.focus();
}

/** Placeholder text that follows the desktop modal and mobile frame copy. */
function ResponsivePlaceholder({ mobile, desktop }: { mobile: string; desktop: string }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute left-4 top-1/2 max-w-[calc(100%-2rem)] -translate-y-1/2 truncate text-base text-[#5f5f5f] opacity-0 peer-placeholder-shown:opacity-100 peer-focus:opacity-0"
    >
      <span className="sm:hidden">{mobile}</span>
      <span className="hidden sm:inline">{desktop}</span>
    </span>
  );
}

export function RegisterForm() {
  const ids = {
    firstName: useId(),
    firstNameError: useId(),
    lastName: useId(),
    lastNameError: useId(),
    email: useId(),
    emailError: useId(),
    password: useId(),
    passwordHint: useId(),
    passwordError: useId(),
    confirmPassword: useId(),
    confirmPasswordError: useId(),
  };
  const successHeadingRef = useRef<HTMLHeadingElement>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (submitted) successHeadingRef.current?.focus();
  }, [submitted]);

  function clearFieldError(field: RegisterField) {
    setFieldErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    if (error) setError(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const validation = validateRegistration({
      firstName,
      lastName,
      email,
      password,
      confirmPassword,
    });
    setFieldErrors(validation);
    setError(null);

    if (Object.keys(validation).length > 0) {
      setError("Please fix the highlighted fields and try again.");
      focusFirstError(validation, ids);
      return;
    }

    setPending(true);
    try {
      await apiFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          password,
          confirmPassword,
        }),
      });
      setSubmitted(true);
    } catch (cause) {
      const serverErrors: FieldErrors = {};
      for (const field of FIELD_ORDER) {
        const message = firstFieldError(cause, field);
        if (message) serverErrors[field] = message;
      }
      if (Object.keys(serverErrors).length > 0) {
        setFieldErrors(serverErrors);
        setError("Please fix the highlighted fields and try again.");
        focusFirstError(serverErrors, ids);
      } else {
        setError(errorMessage(cause));
      }
    } finally {
      setPending(false);
    }
  }

  if (submitted) {
    const displayName = firstName.trim();

    return (
      <div className="relative overflow-hidden pb-2 text-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-8 h-[360px] bg-[repeating-conic-gradient(from_0deg_at_50%_30%,#e9edf1_0deg_8deg,#fbfcfc_8deg_16deg)] opacity-90 [mask-image:radial-gradient(72%_72%_at_50%_30%,black_40%,transparent_100%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-4 h-[220px] w-[320px] -translate-x-1/2 rounded-full bg-white/80 blur-2xl"
        />

        <div className="relative">
          <span className="mx-auto grid size-32 place-items-center rounded-full bg-[linear-gradient(160deg,#0f324a_0%,#1f6493_45%,#33a7f5_100%)] shadow-[0_16px_36px_-12px_rgba(15,50,74,0.55)] ring-4 ring-white sm:size-36">
            <Check className="size-14 stroke-[3] text-white sm:size-16" aria-hidden />
          </span>

          <h1
            ref={successHeadingRef}
            tabIndex={-1}
            className={`mt-6 text-2xl font-semibold leading-tight tracking-[-0.02em] text-[#171918] ${FOCUS_RING}`}
          >
            Welcome to PaySplit{displayName ? `, ${displayName}` : ""}
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#555653]">
            Your account has been created successfully. We sent a verification link to{" "}
            <span className="break-words font-medium text-[#171918]">{email.trim()}</span>. Open it to
            activate your account, then personalise your profile and set up your salary partitions
            in under 3 minutes.
          </p>

          <ol className="mt-6 grid gap-3 text-left sm:grid-cols-2">
            <li className="relative rounded-2xl border border-[#c2e5fc] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,.04)] before:absolute before:left-1/2 before:top-full before:h-3 before:w-px before:-translate-x-1/2 before:bg-[repeating-linear-gradient(to_bottom,#c2c2c2_0_3px,transparent_3px_6px)] sm:before:hidden">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold leading-none text-white">
                <Star className="size-3" aria-hidden />
                Step 1
              </span>
              <p className="mt-3 text-sm font-semibold leading-5 text-[#171918]">
                Profile &amp; Identity Verification
              </p>
              <p className="mt-1 text-sm leading-5 text-[#555653]">Biometric liveness</p>
            </li>
            <li className="rounded-2xl border border-[#e4e4e4] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,.04)]">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef1f3] px-2.5 py-1 text-[11px] font-semibold leading-none text-[#5f5f5f]">
                <Star className="size-3" aria-hidden />
                Step 2
              </span>
              <p className="mt-3 text-sm font-semibold leading-5 text-[#171918]">Setup Checklist</p>
              <p className="mt-1 text-sm leading-5 text-[#555653]">Income, vaults &amp; rules</p>
            </li>
          </ol>

          <div className="mt-7 grid grid-cols-2 gap-3">
            <Button
              asChild
              variant="outline"
              className="h-12 w-full rounded-lg border-[#d7d7d7] bg-white px-3 text-sm font-medium text-[#171918] hover:bg-[#f5f5f5] sm:h-[56px] sm:rounded-xl sm:text-base"
            >
              <Link href="/login">Go to login</Link>
            </Button>
            <Button
              asChild
              className="h-12 w-full rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-[#1c5f88] sm:h-[56px] sm:rounded-xl sm:text-base"
            >
              <Link href={`/verify-email?email=${encodeURIComponent(email.trim())}`}>
                Resend email
              </Link>
            </Button>
          </div>

          <p className="mt-3">
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className={`inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4 hover:text-[#1c5f88] ${FOCUS_RING}`}
            >
              Wrong email? Edit details
            </button>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-5 flex items-center justify-between gap-3 sm:hidden">
        <Link
          href="/"
          aria-label="Go back to homepage"
          className={`grid size-11 shrink-0 place-items-center rounded-full bg-white text-[#171918] shadow-[0_2px_8px_rgba(23,25,24,0.08)] ring-1 ring-[#eef1f3] transition-colors hover:bg-[#f5f5f5] ${FOCUS_RING}`}
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <p className="text-sm leading-5 text-[#323232]">
          Already have an account?{" "}
          <Link
            href="/login"
            className={`font-medium text-primary underline-offset-4 hover:underline ${FOCUS_RING}`}
          >
            Login
          </Link>
        </p>
      </div>

      <div className="text-center">
        <h1 className="text-2xl font-semibold leading-tight tracking-[-0.02em] text-[#171918]">
          <span className="sm:hidden">Create Account</span>
          <span className="hidden sm:inline">Create an account</span>
        </h1>
        <p className="mt-1.5 text-sm leading-5 text-[#555653]">
          <span className="sm:hidden">Enter your details, to create your account</span>
          <span className="hidden sm:inline">Enter your email to create account</span>
        </p>
      </div>

      <form className="mt-6" noValidate onSubmit={handleSubmit} aria-busy={pending}>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor={ids.firstName} className={LABEL_CLASS}>
                First Name
              </Label>
              <div className="relative">
                <Input
                  id={ids.firstName}
                  value={firstName}
                  onChange={(event) => {
                    setFirstName(event.target.value);
                    clearFieldError("firstName");
                  }}
                  autoComplete="given-name"
                  placeholder=" "
                  required
                  maxLength={50}
                  aria-invalid={fieldErrors.firstName ? true : undefined}
                  aria-describedby={fieldErrors.firstName ? ids.firstNameError : undefined}
                  className={`${INPUT_CLASS} peer`}
                />
                <ResponsivePlaceholder mobile="e.g John" desktop="Enter first name" />
              </div>
              {fieldErrors.firstName ? (
                <p id={ids.firstNameError} className="mt-1.5 text-sm leading-5 text-destructive">
                  {fieldErrors.firstName}
                </p>
              ) : null}
            </div>

            <div>
              <Label htmlFor={ids.lastName} className={LABEL_CLASS}>
                Last Name
              </Label>
              <div className="relative">
                <Input
                  id={ids.lastName}
                  value={lastName}
                  onChange={(event) => {
                    setLastName(event.target.value);
                    clearFieldError("lastName");
                  }}
                  autoComplete="family-name"
                  placeholder=" "
                  required
                  maxLength={50}
                  aria-invalid={fieldErrors.lastName ? true : undefined}
                  aria-describedby={fieldErrors.lastName ? ids.lastNameError : undefined}
                  className={`${INPUT_CLASS} peer`}
                />
                <ResponsivePlaceholder mobile="e.g John" desktop="Enter last name" />
              </div>
              {fieldErrors.lastName ? (
                <p id={ids.lastNameError} className="mt-1.5 text-sm leading-5 text-destructive">
                  {fieldErrors.lastName}
                </p>
              ) : null}
            </div>
          </div>

          <div>
            <Label htmlFor={ids.email} className={LABEL_CLASS}>
              Email Address
            </Label>
            <div className="relative">
              <Input
                id={ids.email}
                type="email"
                inputMode="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  clearFieldError("email");
                }}
                autoComplete="email"
                placeholder=" "
                required
                aria-invalid={fieldErrors.email ? true : undefined}
                aria-describedby={fieldErrors.email ? ids.emailError : undefined}
                className={`${INPUT_CLASS} peer`}
              />
              <ResponsivePlaceholder mobile="e.g John@gmail.com" desktop="Enter your email" />
            </div>
            {fieldErrors.email ? (
              <p id={ids.emailError} className="mt-1.5 text-sm leading-5 text-destructive">
                {fieldErrors.email}
              </p>
            ) : null}
          </div>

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
                autoComplete="new-password"
                minLength={10}
                maxLength={128}
                required
                placeholder="At least 10 characters"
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
                autoComplete="new-password"
                minLength={10}
                maxLength={128}
                required
                placeholder="Re-enter your password"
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
        </div>

        {error ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-[#f2c4bc] bg-[#fdf2f0] px-4 py-3 text-sm leading-5 text-[#9b2c1d]"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-8 sm:-mx-6 sm:mt-6 sm:border-t sm:border-[#e1e1e1] sm:px-6 sm:pt-6">
          <Button
            type="submit"
            disabled={pending}
            aria-busy={pending}
            className={PRIMARY_BUTTON_CLASS}
          >
            {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
            <span className="sm:hidden">Sign Up</span>
            <span className="hidden sm:inline">Confirm</span>
          </Button>
          <p role="status" className="sr-only">
            {pending ? "Creating your account…" : ""}
          </p>
          <p className="mt-4 hidden text-center text-sm leading-5 text-[#555653] sm:block">
            Already have an account?{" "}
            <Link
              href="/login"
              className={`font-medium text-primary underline underline-offset-4 hover:text-[#1c5f88] ${FOCUS_RING}`}
            >
              Sign in
            </Link>
          </p>
        </div>
      </form>
    </div>
  );
}
