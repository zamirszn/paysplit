import Link from "next/link";
import { ArrowRight, Check, Lock, Wallet } from "lucide-react";

import { Logo } from "@/components/app/logo";
import { Button } from "@/components/ui/button";

const FEATURES = [
  {
    icon: Wallet,
    title: "Split on payday, automatically",
    body: "Fixed amounts or percentages of your salary move to wallets and bank accounts the moment your salary lands.",
  },
  {
    icon: Lock,
    title: "Bank-grade money controls",
    body: "Every kobo is tracked in a double-entry ledger. Transfers are idempotent, retried safely and never paid twice.",
  },
  {
    icon: Check,
    title: "Know where it went",
    body: "A searchable ledger, receipts, statements and notifications for every movement — salary in, allocations out.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#fbfbfb]">
      <header className="mx-auto flex h-20 w-full max-w-[1400px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" aria-label="PaySplit home">
          <Logo />
        </Link>
        <nav aria-label="Marketing" className="hidden items-center gap-7 text-sm text-[#5f5f5f] md:flex">
          <a href="#product" className="hover:text-foreground">Product</a>
          <a href="#how" className="hover:text-foreground">How it works</a>
          <a href="#security" className="hover:text-foreground">Security</a>
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost">
            <Link href="/login">Login</Link>
          </Button>
          <Button asChild>
            <Link href="/register">
              Get started <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Button>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden px-4 pb-24 pt-16 text-center sm:px-6 lg:px-8">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(60%_70%_at_50%_0%,#d6edfd_0%,rgba(251,251,251,0)_70%)]"
            aria-hidden
          />
          <h1 className="mx-auto max-w-4xl text-5xl font-light leading-[1.02] tracking-[-0.04em] sm:text-6xl lg:text-7xl">
            Manage Your Finances
            <span className="block">Easier Than Ever</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base text-[#5f5f5f]">
            PaySplit turns payday into a plan. Allocate your salary to savings, rent and family
            automatically — while keeping every movement auditable.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg" className="rounded-lg bg-[#171918] px-6 text-white hover:bg-black">
              <Link href="/register">
                Get started <ArrowRight className="size-4" aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-lg">
              <Link href="/login">Login <ArrowRight className="size-4" aria-hidden /></Link>
            </Button>
          </div>

          <div className="mx-auto mt-16 flex max-w-4xl items-end justify-center">
            <div className="relative h-56 w-64 rotate-[-6deg] rounded-2xl bg-[linear-gradient(135deg,#0f324a,#33a7f5)] p-5 text-left text-white shadow-xl sm:w-72">
              <Logo tone="light" />
              <p className="mt-10 text-xs uppercase tracking-widest text-white/70">Salary account</p>
              <p className="mt-1 text-lg font-semibold">₦850,000</p>
            </div>
            <div className="relative z-10 -mx-6 h-64 w-72 rounded-2xl bg-white p-6 text-left shadow-2xl sm:w-80">
              <div className="flex items-center justify-between">
                <Logo tone="dark" />
                <span className="text-xs text-[#686868]">PaySplit</span>
              </div>
              <p className="mt-12 text-xs uppercase tracking-widest text-[#686868]">Card number</p>
              <p className="mt-1 font-mono text-lg tracking-widest">•••• •••• •••• 2345</p>
              <div className="mt-8 flex items-end justify-between text-xs text-[#5f5f5f]">
                <span>Paul Clarke</span>
                <span>NGN</span>
              </div>
            </div>
            <div className="relative h-56 w-64 rotate-[6deg] rounded-2xl bg-[#171918] p-5 text-left text-white shadow-xl sm:w-72">
              <Logo tone="light" />
              <p className="mt-10 text-xs uppercase tracking-widest text-white/60">Split running</p>
              <p className="mt-1 text-lg font-semibold">72% allocated</p>
            </div>
          </div>
        </section>

        <section id="product" className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-4 md:grid-cols-3">
            {FEATURES.map((feature) => (
              <article key={feature.title} className="rounded-2xl border border-border bg-white p-6">
                <span className="grid size-11 place-items-center rounded-lg bg-accent text-primary">
                  <feature.icon className="size-5" aria-hidden />
                </span>
                <h2 className="mt-4 text-base font-semibold">{feature.title}</h2>
                <p className="mt-2 text-sm text-[#5f5f5f]">{feature.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="how" className="mx-auto max-w-[1200px] px-4 pb-16 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#ebf6fe] p-8 sm:p-12">
            <h2 className="max-w-lg text-3xl font-light tracking-[-0.03em]">
              Three steps from salary to savings.
            </h2>
            <ol className="mt-8 grid gap-6 md:grid-cols-3">
              {[
                ["Verify once", "Confirm your identity and reserve a dedicated salary account."],
                ["Set destinations", "Create wallets and verified beneficiaries, then add split rules."],
                ["Get paid", "Your salary arrives and the split runs — with receipts and statements."],
              ].map(([title, body], index) => (
                <li key={title}>
                  <span className="text-xs font-semibold text-primary">0{index + 1}</span>
                  <h3 className="mt-2 font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-[#555653]">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="security" className="mx-auto max-w-[900px] px-4 pb-24 text-center sm:px-6 lg:px-8">
          <h2 className="text-2xl font-semibold">Built like a ledger, not a spreadsheet</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-[#5f5f5f]">
            Double-entry postings, derived balances, deterministic idempotency keys and
            provider-side references. Corrections are reversing entries, never edits.
          </p>
          <Button asChild size="lg" className="mt-6 rounded-lg">
            <Link href="/register">Create your account</Link>
          </Button>
        </section>
      </main>

      <footer className="border-t border-border bg-white py-8">
        <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-3 px-4 text-xs text-[#686868] sm:flex-row sm:px-6 lg:px-8">
          <Logo className="text-sm" />
          <p>PaySplit — salary splitting made simple. Built for NGN.</p>
        </div>
      </footer>
    </div>
  );
}
