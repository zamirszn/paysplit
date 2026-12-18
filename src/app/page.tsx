import Link from "next/link";
import {
  ArrowRight,
  Check,
  EyeOff,
  Landmark,
  Lock,
  ReceiptText,
  Send,
  ShieldCheck,
  Wallet,
} from "lucide-react";

import { Logo, LogoMark } from "@/components/app/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { href: "#top", label: "Home", current: true },
  { href: "#product", label: "Features", current: false },
  { href: "#how", label: "How it works", current: false },
  { href: "#security", label: "Security", current: false },
];

const FEATURES = [
  {
    icon: Wallet,
    title: "Split on payday, automatically",
    body: "Set fixed naira amounts or percentages of your salary. Rules run in priority order the moment a salary credit is confirmed.",
  },
  {
    icon: Lock,
    title: "Every kobo on a ledger",
    body: "Double-entry, append-only postings with derived balances and deterministic idempotency keys — no double payouts, no edited history.",
  },
  {
    icon: ReceiptText,
    title: "Receipts, statements, alerts",
    body: "Search every movement, download PDF receipts and reconciling CSV or PDF statements, and get notified in-app and by email.",
  },
];

const STEPS = [
  {
    title: "Verify once",
    body: "Complete identity verification with your BVN or NIN, then reserve your dedicated salary account.",
  },
  {
    title: "Set destinations",
    body: "Create savings wallets and bank-name-verified beneficiaries, then add fixed or percentage split rules.",
  },
  {
    title: "Get paid",
    body: "When your salary lands, PaySplit pays your rules in order, keeps the remainder, and records it all.",
  },
];

const SECURITY_POINTS = [
  {
    title: "One split per salary credit",
    body: "A database uniqueness constraint and row-level locking make concurrent webhooks and retries race safely.",
  },
  {
    title: "Uncertain is never retried blindly",
    body: "Timeouts and 5xx responses mark a payout uncertain. The reconciler asks the provider before any further attempt.",
  },
  {
    title: "Webhooks are deduplicated first",
    body: "Raw events are stored once per provider event id, processed idempotently, and terminal states never regress.",
  },
  {
    title: "KYC enforced in the service layer",
    body: "Unverified accounts can configure rules, but cannot activate them, move money, or receive splits.",
  },
];

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2271a3]";

type CardTone = "white" | "blue" | "dark";

const CARD_TONES: Record<
  CardTone,
  {
    shell: string;
    markCircle: string;
    markSlash: string;
    wordmark: string;
    label: string;
    value: string;
    icon: string;
  }
> = {
  white: {
    shell: "bg-[linear-gradient(145deg,#ffffff_0%,#f6f8fa_100%)] shadow-[0_30px_70px_-20px_rgba(15,50,74,0.38)] ring-1 ring-black/5",
    markCircle: "fill-[#171918]",
    markSlash: "stroke-white",
    wordmark: "text-[#171918]",
    label: "text-[#555653]",
    value: "text-[#171918]",
    icon: "text-[#171918]",
  },
  blue: {
    shell: "bg-[linear-gradient(140deg,#2271a3_0%,#1f6493_45%,#144362_100%)] shadow-[0_24px_60px_-24px_rgba(15,50,74,0.5)]",
    markCircle: "fill-white",
    markSlash: "stroke-[#2271a3]",
    wordmark: "text-white",
    label: "text-white",
    value: "text-white",
    icon: "text-white",
  },
  dark: {
    shell: "bg-[linear-gradient(140deg,#4f5352_0%,#262928_50%,#0f1110_100%)] shadow-[0_24px_60px_-24px_rgba(15,50,74,0.5)]",
    markCircle: "fill-white",
    markSlash: "stroke-[#171918]",
    wordmark: "text-white",
    label: "text-white",
    value: "text-white",
    icon: "text-white",
  },
};

function ContactlessIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" className={className}>
      <path d="M8.5 12.5c3 3.5 3 7.5 0 11" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M14.5 9c4.5 5 4.5 13 0 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M20.5 5.5c6 6.5 6 18.5 0 25" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M26.5 2c7.5 8 7.5 24 0 32" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function PayCard({ tone, className }: { tone: CardTone; className?: string }) {
  const palette = CARD_TONES[tone];

  return (
    <div
      className={cn(
        "relative aspect-[564/354] overflow-hidden rounded-[clamp(18px,2.6vw,28px)] p-[clamp(18px,3.12vw,45px)]",
        palette.shell,
        className,
      )}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-start justify-between gap-3">
          <span className="inline-flex items-center gap-[clamp(8px,1.2vw,15px)]">
            <LogoMark
              className="size-[clamp(28px,4vw,58px)]"
              circleClassName={palette.markCircle}
              slashClassName={palette.markSlash}
            />
            <span
              className={cn(
                "text-[clamp(17px,2.1vw,30px)] font-semibold leading-none tracking-[-0.03em]",
                palette.wordmark,
              )}
            >
              PaySplit
            </span>
          </span>
          <ContactlessIcon className={cn("size-[clamp(22px,3vw,42px)]", palette.icon)} />
        </div>

        <div className="mt-auto">
          <p className={cn("text-[clamp(12px,1.15vw,16px)] font-medium leading-5", palette.label)}>
            Card Number
          </p>
          <div className="mt-[clamp(4px,0.8vw,10px)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-[clamp(6px,1.2vw,16px)]">
              <p
                className={cn(
                  "whitespace-nowrap text-[clamp(14px,1.65vw,23px)] font-medium tracking-[0.1em]",
                  palette.value,
                )}
              >
                **** **** **** 2345
              </p>
              <EyeOff className={cn("size-[clamp(15px,1.7vw,24px)]", palette.icon)} aria-hidden />
            </div>
            <svg
              viewBox="0 0 90 26"
              fill="none"
              aria-hidden="true"
              className={cn(
                "hidden h-[clamp(12px,1.8vw,26px)] w-[clamp(40px,6.4vw,89px)] sm:block",
                palette.icon,
              )}
            >
              <path
                d="M2 19c7-11 11 3 17-2s7-10 13-5 10 11 19 1 12-8 22-10 11 3 15 5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <dl className="mt-[clamp(10px,1.7vw,24px)] flex items-start gap-[clamp(24px,10vw,141px)]">
            <div>
              <dt className={cn("text-[clamp(11px,1.15vw,16px)] font-medium leading-5", palette.label)}>
                Exp. Date
              </dt>
              <dd
                className={cn(
                  "mt-[clamp(2px,0.4vw,6px)] text-[clamp(15px,1.65vw,23px)] font-medium leading-6",
                  palette.value,
                )}
              >
                02/26
              </dd>
            </div>
            <div>
              <dt className={cn("text-[clamp(11px,1.15vw,16px)] font-medium leading-5", palette.label)}>
                CVV
              </dt>
              <dd
                className={cn(
                  "mt-[clamp(2px,0.4vw,6px)] text-[clamp(15px,1.65vw,23px)] font-medium leading-6",
                  palette.value,
                )}
              >
                567
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}

function PayCardStack() {
  const label =
    "PaySplit salary card artwork: three overlapping cards, including a white card showing a masked number ending 2345, expiry 02/26 and CVV 567.";

  return (
    <div className="relative mx-auto mt-14 w-full max-w-[1164px] lg:mt-[76px]">
      <div role="img" aria-label={label} className="relative hidden aspect-[1164/424] w-full md:block">
        <PayCard tone="blue" className="absolute left-0 top-[16.3%] w-[48.45%]" />
        <PayCard tone="white" className="absolute left-[25.17%] top-0 z-10 w-[48.45%]" />
        <PayCard tone="dark" className="absolute left-[51.55%] top-[16.3%] w-[48.45%]" />
      </div>
      <div role="img" aria-label={label} className="mx-auto max-w-[420px] md:hidden">
        <PayCard tone="white" className="w-full" />
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-[#fbfbfb] text-foreground">
      <a
        href="#main"
        className={cn(
          "sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:text-sm focus:font-medium focus:shadow-lg",
          FOCUS_RING,
        )}
      >
        Skip to content
      </a>

      <header className="relative z-30 mx-auto flex h-[84px] w-full max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8 lg:h-[102px] lg:px-[50px]">
        <Link
          href="/"
          aria-label="PaySplit home"
          className={cn("inline-flex min-h-11 shrink-0 items-center rounded-lg", FOCUS_RING)}
        >
          <Logo />
        </Link>

        <nav
          aria-label="Primary"
          className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-8 lg:flex"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              aria-current={item.current ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-md py-1 text-base transition-colors",
                FOCUS_RING,
                item.current
                  ? "font-medium text-[#171918]"
                  : "text-[#555653] hover:text-[#171918]",
              )}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/login"
            className={cn(
              "inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-[#323232] transition-colors hover:text-[#171918] sm:px-3 lg:hidden",
              FOCUS_RING,
            )}
          >
            Log in
          </Link>
          <Button
            asChild
            className="h-11 rounded-xl bg-[#171918] px-4 text-sm font-medium text-white hover:bg-black sm:px-5 lg:h-[60px] lg:px-6 lg:text-base"
          >
            <Link href="/register">
              Get Started <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Button>
        </div>
      </header>

      <main id="main">
        <section id="top" className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute inset-0 bg-[linear-gradient(180deg,#f7f8f9_0%,#f1f4f7_55%,#eef3f8_100%)]" />
            <div className="absolute left-[-8%] top-[48%] h-[620px] w-[620px] rounded-full bg-[#8ecdfa] opacity-60 blur-[120px]" />
            <div className="absolute left-[18%] top-[58%] h-[360px] w-[360px] rounded-full bg-[#5cb9f7] opacity-40 blur-[100px]" />
            <div className="absolute right-[-4%] top-[50%] h-[540px] w-[540px] rounded-full bg-[#4b4f4e] opacity-50 blur-[110px]" />
            <div className="absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(60%_100%_at_50%_0%,#ffffff_0%,rgba(255,255,255,0)_70%)]" />
          </div>

          <div className="relative mx-auto w-full max-w-[1440px] px-5 pb-16 pt-10 sm:px-8 sm:pt-16 lg:px-[50px] lg:pb-24 lg:pt-[112px]">
            <div className="mx-auto max-w-[1000px] text-center">
              <h1 className="text-balance font-light text-[34px] leading-[1.05] tracking-[-0.035em] text-[#171918] sm:text-[60px] lg:text-[76px] lg:leading-[1.02]">
                Manage Your Finances
                <span className="block">Easier Than Ever</span>
              </h1>
              <p className="mx-auto mt-5 max-w-[690px] text-base leading-6 text-[#555653] sm:mt-[18px]">
                PaySplit turns payday into a plan. Your salary lands in a dedicated account and is
                routed to savings wallets and verified beneficiaries automatically — with every kobo
                tracked in a double-entry ledger.
              </p>
              <div className="mt-10 flex flex-wrap items-center justify-center gap-3 sm:mt-12 lg:mt-[58px]">
                <Button
                  asChild
                  className="h-12 rounded-xl bg-[#171918] px-6 text-base font-medium text-white hover:bg-black lg:h-[60px]"
                >
                  <Link href="/register">
                    Get Started <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-12 rounded-xl border-[#d7d7d7] bg-white/70 px-6 text-base font-medium text-[#171918] hover:bg-white lg:h-[60px]"
                >
                  <Link href="/login">
                    Login <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </Button>
              </div>
            </div>

            <PayCardStack />
          </div>
        </section>

        <section
          id="product"
          aria-labelledby="product-title"
          className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 lg:px-12 lg:py-24"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              Built for payday
            </p>
            <h2
              id="product-title"
              className="mt-3 text-balance font-light text-3xl leading-[1.1] tracking-[-0.03em] text-[#171918] sm:text-5xl"
            >
              Everything your salary needs to do, done automatically.
            </h2>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-3 lg:mt-12 lg:gap-6">
            {FEATURES.map((feature) => (
              <article
                key={feature.title}
                className="rounded-2xl border border-[#e4e4e4] bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,.04)] sm:p-7"
              >
                <span className="grid size-12 place-items-center rounded-xl bg-[#ebf6fe] text-primary">
                  <feature.icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-5 text-lg font-semibold tracking-[-0.01em] text-[#171918]">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#555653]">{feature.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          id="how"
          aria-labelledby="how-title"
          className="mx-auto max-w-[1400px] px-5 pb-20 sm:px-8 lg:px-12 lg:pb-24"
        >
          <div className="rounded-[28px] bg-[#ebf6fe] p-6 sm:p-10 lg:p-14">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-xl">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                  How it works
                </p>
                <h2
                  id="how-title"
                  className="mt-3 text-balance font-light text-3xl leading-[1.1] tracking-[-0.03em] text-[#171918] sm:text-5xl"
                >
                  Three steps from salary to savings.
                </h2>
              </div>
              <div className="flex items-center gap-2 text-sm text-[#414141]">
                <Landmark className="size-4 text-primary" aria-hidden />
                <span>NGN salary account</span>
                <ArrowRight className="size-4 text-[#7c7c7c]" aria-hidden />
                <Wallet className="size-4 text-primary" aria-hidden />
                <span>Wallets &amp; beneficiaries</span>
              </div>
            </div>

            <ol className="mt-10 grid gap-8 md:grid-cols-3 lg:gap-10">
              {STEPS.map((step, index) => (
                <li key={step.title} className="border-t border-[#c2e5fc] pt-5">
                  <span className="text-xs font-semibold tracking-[0.16em] text-primary">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 className="mt-2 text-lg font-semibold text-[#171918]">{step.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-[#414141]">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="security"
          aria-labelledby="security-title"
          className="mx-auto max-w-[1400px] px-5 pb-20 sm:px-8 lg:px-12 lg:pb-24"
        >
          <div className="relative overflow-hidden rounded-[28px] bg-[linear-gradient(135deg,#0f324a_0%,#144362_45%,#171918_100%)] p-6 text-white sm:p-10 lg:p-14">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-24 -top-24 size-[420px] rounded-full bg-[#33a7f5] opacity-20 blur-[100px]"
            />
            <div className="relative grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#85caf9]">
                  Built like a ledger
                </p>
                <h2
                  id="security-title"
                  className="mt-3 text-balance font-light text-3xl leading-[1.1] tracking-[-0.03em] sm:text-5xl"
                >
                  Money that can be checked, not just trusted.
                </h2>
                <p className="mt-4 max-w-lg text-base leading-7 text-[#d6edfd]">
                  Every movement is a balanced double-entry transaction in an append-only ledger.
                  Balances are derived from entries, corrections are reversing transactions, and
                  payouts carry deterministic idempotency keys all the way to the provider.
                </p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <Button
                    asChild
                    className="h-12 rounded-xl bg-white px-6 text-base font-medium text-[#171918] hover:bg-[#ebf6fe] focus-visible:ring-[#85caf9] lg:h-[56px]"
                  >
                    <Link href="/register">
                      Create your account <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    className="h-12 rounded-xl border-white/30 bg-transparent px-6 text-base font-medium text-white hover:bg-white/10 hover:text-white focus-visible:ring-[#85caf9] lg:h-[56px]"
                  >
                    <Link href="/login">Log in</Link>
                  </Button>
                </div>
              </div>

              <ul className="grid gap-3 sm:grid-cols-2">
                {SECURITY_POINTS.map((point) => (
                  <li
                    key={point.title}
                    className="rounded-2xl border border-white/15 bg-white/[0.06] p-4"
                  >
                    <span className="grid size-8 place-items-center rounded-full bg-white/15 text-white">
                      <Check className="size-4" aria-hidden />
                    </span>
                    <h3 className="mt-3 text-sm font-semibold text-white">{point.title}</h3>
                    <p className="mt-1.5 text-sm leading-6 text-[#d6edfd]">{point.body}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="cta-title"
          className="mx-auto max-w-[900px] px-5 pb-20 text-center sm:px-8 lg:pb-24"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Ready when you are
          </p>
          <h2
            id="cta-title"
            className="mt-3 text-balance font-light text-3xl leading-[1.1] tracking-[-0.03em] text-[#171918] sm:text-5xl"
          >
            Put your salary on autopilot.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-[#555653]">
            Set your split rules once. On payday, PaySplit moves what you planned, leaves the rest in
            your salary account, and gives you the record to prove it.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button
              asChild
              className="h-12 rounded-xl bg-[#171918] px-6 text-base font-medium text-white hover:bg-black lg:h-[56px]"
            >
              <Link href="/register">
                Get Started <ArrowRight className="size-4" aria-hidden />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-12 rounded-xl border-[#d7d7d7] bg-white px-6 text-base font-medium text-[#171918] hover:bg-[#f5f5f5] lg:h-[56px]"
            >
              <Link href="/login">Log in</Link>
            </Button>
          </div>
          <p className="mt-5 inline-flex items-center gap-2 text-sm text-[#555653]">
            <ShieldCheck className="size-4 text-primary" aria-hidden />
            KYC-gated accounts. NGN only. Built for Nigeria.
          </p>
        </section>
      </main>

      <footer className="border-t border-[#e4e4e4] bg-white">
        <div className="mx-auto max-w-[1400px] px-5 py-12 sm:px-8 lg:px-12">
          <div className="grid gap-10 md:grid-cols-[1.5fr_1fr_1fr]">
            <div className="max-w-sm">
              <Link
                href="/"
                aria-label="PaySplit home"
                className={cn("inline-flex min-h-11 items-center rounded-lg", FOCUS_RING)}
              >
                <Logo />
              </Link>
              <p className="mt-4 text-sm leading-6 text-[#555653]">
                Automatic salary splitting for NGN. Salaries land, rules run, and every kobo stays on
                the ledger.
              </p>
              <p className="mt-4 inline-flex items-center gap-2 text-sm text-[#414141]">
                <Send className="size-4 text-primary" aria-hidden />
                Payday, without the spreadsheet.
              </p>
            </div>

            <nav aria-label="Product">
              <p className="text-sm font-semibold text-[#171918]">Product</p>
              <ul className="mt-4 space-y-1 text-sm">
                <li>
                  <a
                    href="#product"
                    className={cn("inline-flex min-h-11 items-center rounded text-[#555653] hover:text-[#171918]", FOCUS_RING)}
                  >
                    Features
                  </a>
                </li>
                <li>
                  <a
                    href="#how"
                    className={cn("inline-flex min-h-11 items-center rounded text-[#555653] hover:text-[#171918]", FOCUS_RING)}
                  >
                    How it works
                  </a>
                </li>
                <li>
                  <a
                    href="#security"
                    className={cn("inline-flex min-h-11 items-center rounded text-[#555653] hover:text-[#171918]", FOCUS_RING)}
                  >
                    Security
                  </a>
                </li>
              </ul>
            </nav>

            <nav aria-label="Account">
              <p className="text-sm font-semibold text-[#171918]">Account</p>
              <ul className="mt-4 space-y-1 text-sm">
                <li>
                  <Link
                    href="/login"
                    className={cn("inline-flex min-h-11 items-center rounded text-[#555653] hover:text-[#171918]", FOCUS_RING)}
                  >
                    Log in
                  </Link>
                </li>
                <li>
                  <Link
                    href="/register"
                    className={cn("inline-flex min-h-11 items-center rounded text-[#555653] hover:text-[#171918]", FOCUS_RING)}
                  >
                    Create an account
                  </Link>
                </li>
                <li>
                  <Link
                    href="/forgot-password"
                    className={cn("inline-flex min-h-11 items-center rounded text-[#555653] hover:text-[#171918]", FOCUS_RING)}
                  >
                    Forgot password
                  </Link>
                </li>
              </ul>
            </nav>
          </div>

          <div className="mt-10 flex flex-col gap-2 border-t border-[#ebebeb] pt-6 text-xs text-[#555653] sm:flex-row sm:items-center sm:justify-between">
            <p>© 2026 PaySplit. All rights reserved.</p>
            <p>Built on a double-entry ledger for NGN salary splitting.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
