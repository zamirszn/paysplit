import Link from "next/link";
import { ArrowRight, Banknote, Check, Landmark, ListChecks, PiggyBank, ShieldCheck } from "lucide-react";

import { cn } from "@/lib/utils";

export const PROMPT_LINK: Record<string, { href: string; cta: string }> = {
  VERIFY_EMAIL: { href: "/verify-email", cta: "Verify email" },
  COMPLETE_PROFILE: { href: "/onboarding", cta: "Complete profile" },
  VERIFY_IDENTITY: { href: "/onboarding", cta: "Verify identity" },
  COMPLETE_LIVENESS: { href: "/onboarding", cta: "Finish liveness" },
  AWAIT_REVIEW: { href: "/onboarding", cta: "View status" },
  RESTART_VERIFICATION: { href: "/onboarding", cta: "Try again" },
  CONTACT_SUPPORT: { href: "/settings", cta: "Contact support" },
  PROVISION_SALARY_ACCOUNT: { href: "/settings", cta: "Create account" },
  KYC_REQUIRED: { href: "/onboarding", cta: "Verify identity" },
  ADD_SPLIT_RULE: { href: "/rules/new", cta: "Add a rule" },
};

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

interface SetupState {
  kycStatus: string;
  emailVerified: boolean;
  profileComplete: boolean;
  hasSalaryAccount: boolean;
  activeRules: number;
  walletCount: number;
  prompts: Array<{ code: string; message: string }>;
}

export function SetupChecklist({
  setup,
  className,
}: {
  setup: SetupState;
  className?: string;
}) {
  if (setup.prompts.length === 0) return null;

  const steps = [
    {
      key: "income",
      title: "Income",
      subtitle: "Salary info",
      icon: Banknote,
      done: setup.profileComplete,
    },
    {
      key: "identity",
      title: "Identity",
      subtitle: "Verification",
      icon: ShieldCheck,
      done: setup.kycStatus === "APPROVED",
    },
    {
      key: "wallets",
      title: "Wallets",
      subtitle: "Savings pocket",
      icon: PiggyBank,
      done: setup.walletCount > 0,
    },
    {
      key: "rules",
      title: "Rules",
      subtitle: "Split strategy",
      icon: ListChecks,
      done: setup.activeRules > 0,
    },
    {
      key: "account",
      title: "Account",
      subtitle: "Direct deposit",
      icon: Landmark,
      done: setup.hasSalaryAccount,
    },
  ];

  const completed = steps.filter((step) => step.done).length;
  const firstPending = steps.findIndex((step) => !step.done);

  return (
    <section
      aria-labelledby="setup-checklist-heading"
      className={cn(
        "rounded-2xl border border-[#c2e5fc] bg-[linear-gradient(180deg,#f7fbff_0%,#eef7fe_100%)] p-4 sm:p-5",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-11 shrink-0 place-items-center rounded-xl border border-[#d6edfd] bg-white text-[#1f6493] shadow-sm"
        >
          <ListChecks className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="setup-checklist-heading"
              className="text-base font-semibold text-[#0f324a]"
            >
              Complete Onboarding
            </h2>
            <span className="text-xs font-medium text-[#1f6493]">
              {completed} of {steps.length} complete
            </span>
          </div>
          <p className="mt-1 text-sm leading-5 text-[#323232]">
            Verify your account to upgrade to a Tier 2. Unlock splitting and get a dedicated
            account number.
          </p>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto pb-1">
        <ol
          aria-label="Setup checklist progress"
          className="grid min-w-[380px] grid-cols-5 gap-1 sm:min-w-0"
        >
          {steps.map((step, index) => {
            const Icon = step.icon;
            const current = !step.done && index === firstPending;
            return (
              <li key={step.key} className="relative flex flex-col items-center text-center">
                {index < steps.length - 1 ? (
                  <span
                    aria-hidden
                    className={cn(
                      "absolute left-[calc(50%+28px)] top-6 h-0.5 w-[calc(100%-56px)] rounded-full",
                      step.done ? "bg-primary" : "bg-[#d7d7d7]",
                    )}
                  />
                ) : null}
                <span
                  aria-hidden
                  className={cn(
                    "relative z-10 grid size-12 place-items-center rounded-xl border",
                    step.done
                      ? "border-primary bg-primary text-white"
                      : current
                        ? "border-[#33a7f5] bg-[#ebf6fe] text-[#1f6493]"
                        : "border-border bg-white text-[#7c7c7c]",
                  )}
                >
                  {step.done ? <Check className="size-5" /> : <Icon className="size-5" />}
                </span>
                <span className="mt-2 text-xs font-medium leading-tight text-[#171918]">
                  {step.title}
                </span>
                <span className="mt-0.5 hidden text-[11px] leading-tight text-[#555653] sm:block">
                  {step.subtitle}
                </span>
                <span className="sr-only">
                  {step.done ? "completed" : current ? "current step" : "not completed"}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {setup.prompts.map((prompt) => {
          const link = PROMPT_LINK[prompt.code] ?? { href: "/onboarding", cta: "Continue" };
          return (
            <li
              key={prompt.code}
              className="flex flex-col gap-1.5 rounded-xl border border-border bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
            >
              <p className="text-sm leading-5 text-[#323232]">{prompt.message}</p>
              <Link
                href={link.href}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center gap-1 self-start rounded-md px-1 text-sm font-medium text-primary hover:underline sm:self-auto",
                  FOCUS_RING,
                )}
              >
                {link.cta}
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
