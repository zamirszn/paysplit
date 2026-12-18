"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";

import { ApiError, apiFetch, errorMessage } from "@/lib/api";
import { naira, nairaInputToMinor } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function MoveToSalaryForm({
  walletId,
  balanceMinor,
}: {
  walletId: string;
  balanceMinor: string;
}) {
  const router = useRouter();
  const id = useId();
  const [amount, setAmount] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  // Keep the same idempotency key for retries of the same amount so a network
  // retry cannot double-move funds.
  const requestRef = useRef<{ key: string; amountMinor: string } | null>(null);

  const zeroBalance = balanceMinor === "0";

  return (
    <form
      noValidate
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        setSuccess(null);

        const minor = nairaInputToMinor(amount);
        if (minor === null || minor <= 0n) {
          setError("Enter an amount greater than zero, e.g. 50,000.");
          return;
        }
        const amountMinor = minor.toString();
        if (requestRef.current?.amountMinor !== amountMinor) {
          requestRef.current = { key: crypto.randomUUID(), amountMinor };
        }
        const idempotencyKey = requestRef.current.key;

        setPending(true);
        try {
          await apiFetch(`/api/wallets/${walletId}/move-to-salary`, {
            method: "POST",
            headers: { "idempotency-key": idempotencyKey },
            body: JSON.stringify({ amountMinor }),
          });
          setAmount("");
          requestRef.current = null;
          setSuccess(`Moved ${naira(minor)} to your salary account.`);
          router.refresh();
        } catch (cause) {
          if (cause instanceof ApiError && cause.code === "INSUFFICIENT_WALLET_BALANCE") {
            setError("That is more than the available wallet balance.");
          } else {
            setError(errorMessage(cause));
          }
        } finally {
          setPending(false);
        }
      }}
    >
      <div>
        <Label htmlFor={id} className="mb-1.5 block text-sm font-medium">
          Amount to move (₦)
        </Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <span
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#555653]"
              aria-hidden
            >
              ₦
            </span>
            <Input
              id={id}
              inputMode="decimal"
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value);
                setError(null);
                setSuccess(null);
              }}
              placeholder={zeroBalance ? "No balance available" : "e.g. 50,000"}
              disabled={pending || zeroBalance}
              aria-invalid={Boolean(error)}
              aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
              className={cn(
                "h-11 rounded-lg pl-8 text-[15px]",
                error && "border-destructive",
              )}
            />
          </div>
          <Button
            type="submit"
            variant="outline"
            className="h-11 shrink-0 rounded-lg px-4"
            disabled={pending || zeroBalance}
          >
            {pending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <ArrowRight className="size-4" aria-hidden />
            )}
            {pending ? "Moving…" : "Move"}
          </Button>
        </div>
        <p id={`${id}-help`} className="mt-1.5 text-xs text-[#555653]">
          Available:{" "}
          <span className="font-medium text-foreground tabular-nums">{naira(balanceMinor)}</span>.
          Moves back to your salary account instantly — no bank involved.
        </p>
      </div>
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="rounded-lg bg-[#fdecea] px-3 py-2.5 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
      {success ? (
        <p role="status" className="rounded-lg bg-[#e9f8ec] px-3 py-2.5 text-sm text-[#0f7a1c]">
          {success}
        </p>
      ) : null}
    </form>
  );
}
