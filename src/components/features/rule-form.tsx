"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Loader2 } from "lucide-react";

import { apiFetch, errorMessage, firstFieldError } from "@/lib/api";
import { nairaInputToMinor, percentInputToBps } from "@/lib/format";
import type { BeneficiaryView } from "@/server/services/beneficiaries";
import type { SplitRuleView } from "@/server/services/rules";
import type { WalletView } from "@/server/services/wallets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

export interface RuleFormValues {
  id?: string;
  name: string;
  destinationType: "WALLET" | "BENEFICIARY";
  walletId: string;
  beneficiaryId: string;
  method: "FIXED" | "PERCENT";
  fixedValue: string;
  percentValue: string;
  priority: number;
  status?: string;
}

export function RuleForm({
  wallets,
  beneficiaries,
  initial,
}: {
  wallets: WalletView[];
  beneficiaries: BeneficiaryView[];
  initial?: RuleFormValues;
}) {
  const router = useRouter();
  const ids = {
    name: useId(),
    priority: useId(),
    destination: useId(),
    value: useId(),
  };
  const editing = Boolean(initial?.id);
  const [name, setName] = useState(initial?.name ?? "");
  const [destinationType, setDestinationType] = useState<"WALLET" | "BENEFICIARY">(
    initial?.destinationType ?? (wallets.length > 0 ? "WALLET" : "BENEFICIARY"),
  );
  const [walletId, setWalletId] = useState(initial?.walletId ?? wallets[0]?.id ?? "");
  const [beneficiaryId, setBeneficiaryId] = useState(
    initial?.beneficiaryId ?? beneficiaries[0]?.id ?? "",
  );
  const [method, setMethod] = useState<"FIXED" | "PERCENT">(initial?.method ?? "PERCENT");
  const [fixedValue, setFixedValue] = useState(initial?.fixedValue ?? "");
  const [percentValue, setPercentValue] = useState(initial?.percentValue ?? "");
  const [priority, setPriority] = useState(initial?.priority ?? 1);
  const [activate, setActivate] = useState(!editing);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fixedMinor = method === "FIXED" ? nairaInputToMinor(fixedValue) : null;
  const percentBps = method === "PERCENT" ? percentInputToBps(percentValue) : null;
  const destinationMissing =
    destinationType === "WALLET" ? !walletId : !beneficiaryId;
  const valueInvalid =
    (method === "FIXED" && (fixedValue.trim().length === 0 || fixedMinor === null || fixedMinor <= 0n)) ||
    (method === "PERCENT" && (percentBps === null || percentBps < 1 || percentBps > 10_000));

  return (
    <form
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        if (destinationMissing) {
          setError(
            destinationType === "WALLET"
              ? "Create a wallet first, then choose it as the destination."
              : "Add a beneficiary first, then choose it as the destination.",
          );
          return;
        }
        if (valueInvalid) {
          setError(
            method === "FIXED"
              ? "Enter a fixed amount greater than zero."
              : "Enter a percentage between 0.01% and 100%.",
          );
          return;
        }

        setPending(true);
        try {
          const payload = {
            name,
            destinationType,
            ...(destinationType === "WALLET" ? { walletId } : { beneficiaryId }),
            method,
            ...(method === "FIXED"
              ? { fixedMinor: (fixedMinor as bigint).toString() }
              : { percentBps: percentBps as number }),
            priority,
          };

          const result = await apiFetch<{ rule: SplitRuleView }>(
            editing ? `/api/rules/${initial!.id}` : "/api/rules",
            {
              method: editing ? "PATCH" : "POST",
              body: JSON.stringify(payload),
            },
          );

          if (activate && result.rule.status !== "active") {
            await apiFetch(`/api/rules/${result.rule.id}/activate`, { method: "POST" });
          }

          router.push("/rules");
          router.refresh();
        } catch (cause) {
          setError(
            firstFieldError(cause, "name") ??
              firstFieldError(cause, "destination") ??
              firstFieldError(cause, "percentBps") ??
              errorMessage(cause),
          );
        } finally {
          setPending(false);
        }
      }}
    >
      <div>
        <Label htmlFor={ids.name} className="mb-1.5 block">Rule name</Label>
        <Input
          id={ids.name}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={80}
          required
          placeholder="e.g. Monthly savings"
        />
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Destination type</legend>
        <div className="inline-flex rounded-lg border border-border bg-white p-1">
          {(
            [
              { value: "WALLET", label: "Move to wallet" },
              { value: "BENEFICIARY", label: "Send to beneficiary" },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={destinationType === option.value}
              onClick={() => setDestinationType(option.value)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                destinationType === option.value
                  ? "bg-secondary text-foreground"
                  : "text-[#5f5f5f] hover:text-foreground"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div>
        <Label htmlFor={ids.destination} className="mb-1.5 block">
          {destinationType === "WALLET" ? "Wallet" : "Beneficiary"}
        </Label>
        {destinationType === "WALLET" ? (
          wallets.length > 0 ? (
            <Select id={ids.destination} value={walletId} onChange={(event) => setWalletId(event.target.value)}>
              {wallets.map((wallet) => (
                <option key={wallet.id} value={wallet.id}>{wallet.name}</option>
              ))}
            </Select>
          ) : (
            <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-muted-foreground">
              No wallets yet. Create one under Destinations first.
            </p>
          )
        ) : beneficiaries.length > 0 ? (
          <Select id={ids.destination} value={beneficiaryId} onChange={(event) => setBeneficiaryId(event.target.value)}>
            {beneficiaries.map((beneficiary) => (
              <option key={beneficiary.id} value={beneficiary.id}>
                {beneficiary.name} · {beneficiary.bankName} {beneficiary.accountNumberMasked}
              </option>
            ))}
          </Select>
        ) : (
          <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-muted-foreground">
            No beneficiaries yet. Add one under Destinations first.
          </p>
        )}
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Method</legend>
        <div className="inline-flex rounded-lg border border-border bg-white p-1">
          {(
            [
              { value: "FIXED", label: "Fix amount" },
              { value: "PERCENT", label: "Percentage" },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={method === option.value}
              onClick={() => setMethod(option.value)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                method === option.value ? "bg-secondary text-foreground" : "text-[#5f5f5f] hover:text-foreground"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={ids.value} className="mb-1.5 block">
            {method === "FIXED" ? "Amount (NGN)" : "Percentage of salary"}
          </Label>
          <Input
            id={ids.value}
            inputMode="decimal"
            value={method === "FIXED" ? fixedValue : percentValue}
            onChange={(event) =>
              method === "FIXED" ? setFixedValue(event.target.value) : setPercentValue(event.target.value)
            }
            placeholder={method === "FIXED" ? "50000" : "15"}
            required
          />
          <p className="mt-1 text-xs text-muted-foreground">
            {method === "PERCENT"
              ? "Calculated on the original salary credit and rounded down."
              : "Taken from available salary after higher-priority rules."}
          </p>
        </div>
        <div>
          <Label htmlFor={ids.priority} className="mb-1.5 block">Priority (1 runs first)</Label>
          <Select
            id={ids.priority}
            value={priority}
            onChange={(event) => setPriority(Number(event.target.value))}
          >
            {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </Select>
        </div>
      </div>

      <label className="flex items-start gap-2 rounded-lg bg-surface px-3 py-2.5 text-sm">
        <input
          type="checkbox"
          checked={activate}
          onChange={(event) => setActivate(event.target.checked)}
          className="mt-0.5 size-4 rounded border-border accent-[#33a7f5]"
        />
        <span>
          <span className="font-medium">Activate this rule</span>
          <span className="block text-xs text-muted-foreground">
            Activation needs an approved KYC. Draft rules never move money.
          </span>
        </span>
      </label>

      {error ? (
        <p role="alert" className="rounded-lg bg-[#fdecea] px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => router.push("/rules")} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {editing ? "Save rule" : activate ? "Create & activate rule" : "Save draft rule"}
        </Button>
      </div>
    </form>
  );
}
