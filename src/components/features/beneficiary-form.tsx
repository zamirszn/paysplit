"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Loader2 } from "lucide-react";

import { apiFetch, errorMessage, firstFieldError } from "@/lib/api";
import { BENEFICIARY_CATEGORIES, categoryLabel } from "@/components/app/category";
import type { BeneficiaryView } from "@/server/services/beneficiaries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

export interface BankOption {
  code: string;
  name: string;
}

export function BeneficiaryForm({ banks }: { banks: BankOption[] }) {
  const router = useRouter();
  const ids = {
    name: useId(),
    category: useId(),
    bank: useId(),
    account: useId(),
    narration: useId(),
  };
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("FAMILY");
  const [bankCode, setBankCode] = useState(banks[0]?.code ?? "");
  const [accountNumber, setAccountNumber] = useState("");
  const [narration, setNarration] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        setPending(true);
        try {
          await apiFetch<{ beneficiary: BeneficiaryView }>("/api/beneficiaries", {
            method: "POST",
            body: JSON.stringify({
              name,
              category,
              bankCode,
              accountNumber,
              ...(narration.trim() ? { narration: narration.trim() } : {}),
            }),
          });
          setName("");
          setAccountNumber("");
          setNarration("");
          router.refresh();
        } catch (cause) {
          setError(
            firstFieldError(cause, "accountNumber") ??
              firstFieldError(cause, "bankCode") ??
              errorMessage(cause),
          );
        } finally {
          setPending(false);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={ids.name} className="mb-1.5 block">Beneficiary name</Label>
          <Input
            id={ids.name}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            required
            placeholder="e.g. Funke Adebayo"
          />
        </div>
        <div>
          <Label htmlFor={ids.category} className="mb-1.5 block">Category</Label>
          <Select id={ids.category} value={category} onChange={(event) => setCategory(event.target.value)}>
            {BENEFICIARY_CATEGORIES.map((value) => (
              <option key={value} value={value}>{categoryLabel(value)}</option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_1fr]">
        <div>
          <Label htmlFor={ids.bank} className="mb-1.5 block">Bank</Label>
          {banks.length > 0 ? (
            <Select id={ids.bank} value={bankCode} onChange={(event) => setBankCode(event.target.value)} required>
              {banks.map((bank) => (
                <option key={bank.code} value={bank.code}>{bank.name}</option>
              ))}
            </Select>
          ) : (
            <Input
              id={ids.bank}
              value={bankCode}
              onChange={(event) => setBankCode(event.target.value)}
              placeholder="Bank code, e.g. 058"
              maxLength={10}
              required
              aria-describedby={`${ids.bank}-help`}
            />
          )}
          <p id={`${ids.bank}-help`} className="mt-1 text-xs text-muted-foreground">
            {banks.length > 0
              ? "We verify the account name with the bank before saving."
              : "The live bank list needs provider credentials; enter the bank code for now."}
          </p>
        </div>
        <div>
          <Label htmlFor={ids.account} className="mb-1.5 block">Account number</Label>
          <Input
            id={ids.account}
            value={accountNumber}
            onChange={(event) => setAccountNumber(event.target.value.replace(/\D/g, ""))}
            inputMode="numeric"
            pattern="\d{10}"
            maxLength={10}
            required
            placeholder="0123456789"
          />
        </div>
      </div>

      <div>
        <Label htmlFor={ids.narration} className="mb-1.5 block">
          Narration <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id={ids.narration}
          value={narration}
          onChange={(event) => setNarration(event.target.value)}
          maxLength={100}
          placeholder="e.g. Monthly support"
        />
      </div>

      {error ? (
        <p role="alert" className="rounded-lg bg-[#fdecea] px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Add beneficiary
        </Button>
      </div>
    </form>
  );
}
