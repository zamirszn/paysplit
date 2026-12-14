"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Loader2 } from "lucide-react";

import { apiFetch, errorMessage } from "@/lib/api";
import { naira, nairaInputToMinor } from "@/lib/format";
import type { SplitExecutionView } from "@/server/services/splits";
import { StatusPill } from "@/components/app/status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AdminPayInForm({
  userId,
  eligible,
  ineligibleReason,
}: {
  userId: string;
  eligible: boolean;
  ineligibleReason: string | null;
}) {
  const router = useRouter();
  const id = useId();
  const [amount, setAmount] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SplitExecutionView | null>(null);

  const minor = amount.trim() ? nairaInputToMinor(amount) : null;

  if (!eligible) {
    return (
      <div className="rounded-xl bg-secondary px-4 py-3 text-sm text-muted-foreground">
        This user is not eligible for a salary pay-in. {ineligibleReason}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="rounded-lg bg-[#fff4e8] px-3 py-2 text-xs text-[#9a5300]">
        <strong>Admin test credit.</strong> The HePaid sandbox has no pay-in API. This records a
        salary credit with <code>source = admin_test</code> and runs the same split planner — it is
        never shown to the user as a live provider receipt.
      </p>

      <form
        className="space-y-3"
        onSubmit={async (event) => {
          event.preventDefault();
          setError(null);
          setResult(null);
          if (minor === null || minor <= 0n) {
            setError("Enter an amount greater than zero, e.g. 850000.");
            return;
          }
          setPending(true);
          try {
            const response = await apiFetch<{ execution: SplitExecutionView | null; source: "admin_test" }>(
              `/api/admin/users/${userId}/test-credit`,
              {
                method: "POST",
                body: JSON.stringify({ amountMinor: minor.toString() }),
              },
            );
            setResult(response.execution);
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
          <Label htmlFor={id} className="mb-1.5 block">Test salary amount (NGN)</Label>
          <div className="flex gap-2">
            <Input
              id={id}
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="850000"
            />
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              Run pay-in
            </Button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Limited to ₦100,000,000 per run and 10 runs per admin per hour.
          </p>
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </form>

      {result ? (
        <div className="rounded-xl border border-border p-4" role="status">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">Split result</p>
            <StatusPill status={result.status} />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <div><dt className="text-muted-foreground">Original</dt><dd className="font-medium">{naira(result.originalMinor)}</dd></div>
            <div><dt className="text-muted-foreground">Available</dt><dd className="font-medium">{naira(result.availableMinor)}</dd></div>
            <div><dt className="text-muted-foreground">Allocated</dt><dd className="font-medium">{naira(result.allocatedMinor)}</dd></div>
            <div><dt className="text-muted-foreground">Remaining</dt><dd className="font-medium">{naira(result.remainderMinor)}</dd></div>
          </dl>
          {(result.items ?? []).length > 0 ? (
            <ul className="mt-3 divide-y divide-border text-xs">
              {(result.items ?? []).map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    {typeof item.destination.name === "string" ? item.destination.name : item.destinationType}
                    <span className="ml-1 text-muted-foreground">
                      (requested {naira(item.requestedMinor)})
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-muted-foreground">{naira(item.allocatedMinor)}</span>
                    <StatusPill status={item.status} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">No active rules ran; funds stayed in salary.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
