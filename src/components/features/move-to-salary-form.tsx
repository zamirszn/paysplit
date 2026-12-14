"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";

import { apiFetch, errorMessage } from "@/lib/api";
import { nairaInputToMinor, naira } from "@/lib/format";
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
  const [success, setSuccess] = useState(false);

  const minor = amount.trim() ? nairaInputToMinor(amount) : null;

  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        setSuccess(false);
        if (minor === null || minor <= 0n) {
          setError("Enter an amount greater than zero, e.g. 50000.");
          return;
        }
        setPending(true);
        try {
          await apiFetch(`/api/wallets/${walletId}/move-to-salary`, {
            method: "POST",
            headers: { "idempotency-key": crypto.randomUUID() },
            body: JSON.stringify({ amountMinor: minor.toString() }),
          });
          setAmount("");
          setSuccess(true);
          router.refresh();
        } catch (cause) {
          setError(errorMessage(cause));
        } finally {
          setPending(false);
        }
      }}
    >
      <div>
        <Label htmlFor={id} className="mb-1.5 block">Move funds to salary</Label>
        <div className="flex gap-2">
          <Input
            id={id}
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder={`Up to ${balanceMinor === "0" ? "0" : "available balance"}`}
          />
          <Button type="submit" variant="outline" disabled={pending || balanceMinor === "0"}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArrowRight className="size-4" aria-hidden />}
            Move
          </Button>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Internal transfer, no bank involved. Available:{" "}
          <span className="font-medium">{naira(balanceMinor)}</span>
        </p>
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {success ? <p role="status" className="text-sm text-[#0f7a1c]">Funds moved to your salary account.</p> : null}
    </form>
  );
}
