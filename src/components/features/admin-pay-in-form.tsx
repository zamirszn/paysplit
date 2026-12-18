"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { CircleAlert, CircleCheck, Loader2, ShieldAlert } from "lucide-react";

import { apiFetch, errorMessage } from "@/lib/api";
import { humanise, naira, nairaInputToMinor } from "@/lib/format";
import type { SplitExecutionView } from "@/server/services/splits";
import { AdminSourceBadge, AdminSplitStatus } from "@/components/features/admin-badges";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusPill } from "@/components/app/status-pill";

/** Matches the server-side per-run cap in `admin.recordTestCredit`. */
const MAX_TEST_CREDIT_MINOR = 10_000_000_000n;

function destinationLabel(item: NonNullable<SplitExecutionView["items"]>[number]): string {
  const name = item.destination.name;
  return typeof name === "string" && name.trim()
    ? name
    : item.destinationType === "WALLET"
      ? "Wallet"
      : "Beneficiary";
}

export function AdminPayInForm({
  userId,
  eligible,
  ineligibleReason,
  autoFocusAmount = false,
}: {
  userId: string;
  eligible: boolean;
  ineligibleReason: string | null;
  autoFocusAmount?: boolean;
}) {
  const router = useRouter();
  const ids = { amount: useId(), hint: useId(), error: useId() };
  const [amount, setAmount] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SplitExecutionView | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (!eligible) {
    return (
      <div className="rounded-xl border border-border bg-secondary px-4 py-3.5 text-sm">
        <p className="font-medium text-foreground">Not eligible for a test pay-in</p>
        <p className="mt-1 text-[#555653]">
          An active salary account, a verified email and approved KYC are required before a test
          credit can be recorded.
          {ineligibleReason ? ` ${ineligibleReason}` : ""}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5 rounded-xl border border-[#f3d7b5] bg-[#fff9f1] px-3.5 py-3 text-xs leading-relaxed text-[#7a4200]">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>
          <strong className="font-semibold">Admin test credit.</strong> The HePaid sandbox has no
          pay-in API. This records a salary credit with{" "}
          <code className="rounded bg-[#fff] px-1 py-0.5 font-mono text-[11px]">source = admin_test</code>{" "}
          and runs the same split planner. It is excluded from Total Salary Paid, never shown as a
          live provider receipt, and sends no customer notification.
        </p>
      </div>

      <form
        className="space-y-3"
        onSubmit={async (event) => {
          event.preventDefault();
          setError(null);
          setSubmitted(false);
          setResult(null);
          const minor = amount.trim() ? nairaInputToMinor(amount) : null;
          if (minor === null) {
            setError("Enter a valid amount, e.g. 850000 or 850000.50.");
            return;
          }
          if (minor <= 0n) {
            setError("Enter an amount greater than zero.");
            return;
          }
          if (minor > MAX_TEST_CREDIT_MINOR) {
            setError("Test credits are limited to ₦100,000,000 per run.");
            return;
          }
          setPending(true);
          try {
            const response = await apiFetch<{
              creditId: string;
              execution: SplitExecutionView | null;
              source: "admin_test";
            }>(`/api/admin/users/${userId}/test-credit`, {
              method: "POST",
              body: JSON.stringify({ amountMinor: minor.toString() }),
            });
            setResult(response.execution);
            setSubmitted(true);
            setAmount("");
            router.refresh();
          } catch (cause) {
            setError(errorMessage(cause));
          } finally {
            setPending(false);
          }
        }}
      >
        <div>
          <Label htmlFor={ids.amount} className="mb-1.5 block text-sm font-medium text-[#323232]">
            Test salary amount (NGN)
          </Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <span
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#555653]"
                aria-hidden
              >
                ₦
              </span>
              <Input
                id={ids.amount}
                inputMode="decimal"
                autoComplete="off"
                autoFocus={autoFocusAmount}
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                  if (error) setError(null);
                }}
                placeholder="850000"
                disabled={pending}
                aria-invalid={error ? true : undefined}
                aria-describedby={`${ids.hint}${error ? ` ${ids.error}` : ""}`}
                className="h-11 rounded-lg pl-7"
              />
            </div>
            <Button type="submit" className="h-11 rounded-lg px-5" disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {pending ? "Running…" : "Run test pay-in"}
            </Button>
          </div>
          <p id={ids.hint} className="mt-1.5 text-xs text-[#555653]">
            Same allocation engine as a provider salary credit. Limited to ₦100,000,000 per run and
            10 runs per admin per hour.
          </p>
        </div>

        {error ? (
          <p
            id={ids.error}
            role="alert"
            className="flex items-start gap-2 rounded-lg bg-[#fdecea] px-3 py-2.5 text-sm text-destructive"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{error}</span>
          </p>
        ) : null}
      </form>

      {submitted && result ? (
        <div className="rounded-xl border border-border bg-white p-4" role="status" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium">Test credit recorded</p>
              <AdminSourceBadge source="admin_test" />
            </div>
            <AdminSplitStatus status={result.status} emptyLabel="No split status" />
          </div>
          <p className="mt-1 text-xs text-[#555653]">
            Credited to the salary account and split using the live allocation rules. Not a provider
            receipt.
          </p>
          <p className="mt-2 break-all font-mono text-[11px] text-[#555653]">
            Execution ref: {result.reference}
          </p>

          <p className="mt-4 text-xs font-medium text-[#323232]">Split result</p>
          <dl className="mt-2 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div>
              <dt className="text-[#555653]">Original</dt>
              <dd className="mt-0.5 text-sm font-medium">{naira(result.originalMinor)}</dd>
            </div>
            <div>
              <dt className="text-[#555653]">Available</dt>
              <dd className="mt-0.5 text-sm font-medium">{naira(result.availableMinor)}</dd>
            </div>
            <div>
              <dt className="text-[#555653]">Allocated</dt>
              <dd className="mt-0.5 text-sm font-medium">{naira(result.allocatedMinor)}</dd>
            </div>
            <div>
              <dt className="text-[#555653]">Remaining</dt>
              <dd className="mt-0.5 text-sm font-medium">{naira(result.remainderMinor)}</dd>
            </div>
          </dl>

          {(result.items ?? []).length > 0 ? (
            <ul className="mt-3 divide-y divide-border border-t border-border text-xs">
              {(result.items ?? []).map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">
                      {destinationLabel(item)}{" "}
                      <span className="font-normal text-[#555653]">
                        ({item.destinationType === "WALLET" ? "wallet" : "beneficiary"})
                      </span>
                    </p>
                    <p className="mt-0.5 text-[#555653]">
                      Requested {naira(item.requestedMinor)}
                      {item.skipReason ? ` · ${humanise(item.skipReason)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{naira(item.allocatedMinor)}</span>
                    <StatusPill status={item.status} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 rounded-lg bg-secondary px-3 py-2.5 text-xs text-[#555653]">
              No split items ran. No active split rules matched, so the full amount stayed in the
              salary account.
            </p>
          )}
        </div>
      ) : null}

      {submitted && !result ? (
        <div
          className="rounded-xl border border-border bg-white p-4 text-sm"
          role="status"
          aria-live="polite"
        >
          <div className="flex flex-wrap items-center gap-2">
            <CircleCheck className="size-4 text-[#0f7a1c]" aria-hidden />
            <p className="font-medium">Test credit recorded</p>
            <AdminSourceBadge source="admin_test" />
          </div>
          <p className="mt-1.5 text-xs text-[#555653]">
            No split execution was created because this employee has no active split rules. The full
            amount stayed in the salary account. This is an admin test credit, not a provider
            receipt.
          </p>
        </div>
      ) : null}
    </div>
  );
}
