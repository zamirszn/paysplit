"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";

import { apiFetch, errorMessage } from "@/lib/api";
import { naira } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { StatusPill } from "./status-pill";

export interface DashboardSalaryAccount {
  status: string;
  accountNumber: string | null;
  accountName: string | null;
  bankName: string | null;
}

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function SalaryBalanceCard({
  balanceMinor: initialBalanceMinor,
  account: initialAccount,
  canProvision,
  className,
}: {
  balanceMinor: string;
  account: DashboardSalaryAccount | null;
  canProvision: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [balanceMinor, setBalanceMinor] = useState(initialBalanceMinor);
  const [account, setAccount] = useState(initialAccount);
  const [visible, setVisible] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const last4 = account?.accountNumber ? account.accountNumber.slice(-4) : null;

  async function provision() {
    setPending(true);
    setError(null);
    try {
      const result = await apiFetch<{
        account: DashboardSalaryAccount | null;
        balanceMinor: string;
      }>("/api/salary-account", { method: "POST" });
      setAccount(result.account);
      setBalanceMinor(result.balanceMinor);
      router.refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      aria-labelledby="salary-balance-heading"
      className={cn(
        "flex flex-col justify-between rounded-2xl border border-border bg-white p-5 shadow-[0_10px_30px_rgba(15,50,74,0.08)] md:border-transparent md:bg-transparent md:p-1 md:shadow-none",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="salary-balance-heading" className="text-sm font-medium text-[#323232]">
          Salary Account Balance
        </h2>
        {account && account.status !== "active" ? <StatusPill status={account.status} /> : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <p
          className="text-[34px] font-semibold leading-none tracking-[-0.04em] text-[#171918] sm:text-[40px]"
          aria-label={visible ? undefined : "Balance hidden"}
        >
          {visible ? naira(balanceMinor) : "₦••••••"}
        </p>
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide salary account balance" : "Show salary account balance"}
          className={cn(
            "grid size-11 place-items-center rounded-full text-[#414141] transition-colors hover:bg-surface",
            FOCUS_RING,
          )}
        >
          {visible ? (
            <Eye className="size-5" aria-hidden />
          ) : (
            <EyeOff className="size-5" aria-hidden />
          )}
        </button>
      </div>

      {account && last4 ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#555653]">
          <span className="font-medium text-[#323232]">****{last4}</span>
          <span>{account.accountName ?? ""}</span>
          {account.bankName ? (
            <span className="hidden sm:inline">· {account.bankName}</span>
          ) : null}
          <Link
            href="/settings"
            className={cn(
              "ml-auto inline-flex min-h-11 items-center rounded-md text-xs font-medium text-primary hover:underline",
              FOCUS_RING,
            )}
          >
            View Account Details
          </Link>
        </div>
      ) : (
        <div className="mt-3">
          <p className="text-xs text-[#555653]">
            Your dedicated salary account has not been created yet.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {canProvision ? (
              <Button
                type="button"
                className="min-h-11"
                disabled={pending}
                onClick={provision}
              >
                {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                Create salary account
              </Button>
            ) : (
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/onboarding">Complete onboarding</Link>
              </Button>
            )}
            <Link
              href="/settings"
              className={cn(
                "inline-flex min-h-11 items-center rounded-md text-xs font-medium text-primary hover:underline",
                FOCUS_RING,
              )}
            >
              View Account Details
            </Link>
          </div>
          {error ? (
            <p role="alert" className="mt-2 text-xs text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
