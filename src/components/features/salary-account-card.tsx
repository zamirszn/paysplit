"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Copy, Loader2 } from "lucide-react";

import { apiFetch, errorMessage } from "@/lib/api";
import { naira } from "@/lib/format";
import { Button } from "@/components/ui/button";

export interface SalaryAccountSummary {
  bankCode: string | null;
  bankName: string | null;
  accountNumber: string | null;
  accountName: string | null;
  status: string;
  currency: string;
}

export function SalaryAccountCard({
  initial,
  canProvision,
}: {
  initial: { account: SalaryAccountSummary | null; balanceMinor: string; currency: "NGN" };
  canProvision: boolean;
}) {
  const router = useRouter();
  const [account, setAccount] = useState(initial.account);
  const [balance, setBalance] = useState(initial.balanceMinor);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const number = account?.accountNumber ?? null;

  return (
    <div className="rounded-2xl border border-border bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">Salary Account Balance</h2>
        <span className="rounded-full bg-secondary px-2 py-0.5 text-xs capitalize text-[#5f5f5f]">
          {account?.status ?? "not created"}
        </span>
      </div>
      <p className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{naira(balance)}</p>

      {number ? (
        <div className="mt-3 space-y-1 text-xs text-muted-foreground">
          <p className="flex items-center gap-1.5">
            <span>****{number.slice(-4)}</span>
            <button
              type="button"
              aria-label="Copy account number"
              className="rounded p-0.5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(number);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                } catch {
                  /* clipboard may be unavailable */
                }
              }}
            >
              <Copy className="size-3.5" aria-hidden />
            </button>
            {copied ? <span role="status">Copied</span> : null}
          </p>
          <p>
            {account?.accountName} · {account?.bankName}
          </p>
        </div>
      ) : (
        <div className="mt-3">
          <p className="text-xs text-muted-foreground">
            Your dedicated account has not been created yet.
          </p>
          {canProvision ? (
            <Button
              type="button"
              size="sm"
              className="mt-3"
              disabled={pending}
              onClick={async () => {
                setPending(true);
                setError(null);
                try {
                  const result = await apiFetch<{
                    account: SalaryAccountSummary | null;
                    balanceMinor: string;
                  }>("/api/salary-account", { method: "POST" });
                  setAccount(result.account);
                  setBalance(result.balanceMinor);
                  router.refresh();
                } catch (cause) {
                  setError(errorMessage(cause));
                } finally {
                  setPending(false);
                }
              }}
            >
              {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              Create salary account
            </Button>
          ) : null}
          {error ? (
            <p role="alert" className="mt-2 text-xs text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
