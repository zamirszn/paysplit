"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";

import { ApiError, apiFetch, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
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

interface FieldErrors {
  name?: string;
  category?: string;
  bank?: string;
  account?: string;
  narration?: string;
  form?: string;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-xs font-medium text-destructive">
      {message}
    </p>
  );
}

export function BeneficiaryForm({
  banks,
  onSuccess,
}: {
  banks: BankOption[];
  onSuccess?: () => void;
}) {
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
  const [errors, setErrors] = useState<FieldErrors>({});
  const [success, setSuccess] = useState<string | null>(null);

  function clearError(field: keyof FieldErrors) {
    setErrors((current) => {
      if (!current[field]) return current;
      return { ...current, [field]: undefined };
    });
    if (success) setSuccess(null);
  }

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setErrors({});
        setSuccess(null);

        const nextErrors: FieldErrors = {};
        if (!name.trim()) nextErrors.name = "Enter a beneficiary name.";
        else if (name.trim().length > 80) nextErrors.name = "Keep the name under 80 characters.";
        if (!/^\d{3,6}$/.test(bankCode.trim())) {
          nextErrors.bank =
            banks.length > 0 ? "Choose a bank." : "Enter a valid bank code (3–6 digits).";
        }
        if (!/^\d{10}$/.test(accountNumber)) {
          nextErrors.account = "Enter the 10-digit account number.";
        }
        if (narration.length > 100) nextErrors.narration = "Keep the narration under 100 characters.";

        if (Object.keys(nextErrors).length > 0) {
          setErrors(nextErrors);
          return;
        }

        setPending(true);
        try {
          await apiFetch<{ beneficiary: BeneficiaryView }>("/api/beneficiaries", {
            method: "POST",
            body: JSON.stringify({
              name: name.trim(),
              category,
              bankCode: bankCode.trim(),
              accountNumber,
              ...(narration.trim() ? { narration: narration.trim() } : {}),
            }),
          });
          setName("");
          setAccountNumber("");
          setNarration("");
          setSuccess("Beneficiary added. You can now create a split rule for them.");
          router.refresh();
          onSuccess?.();
        } catch (cause) {
          if (cause instanceof ApiError) {
            const next: FieldErrors = {
              name: cause.fieldErrors.name?.[0],
              category: cause.fieldErrors.category?.[0],
              bank: cause.fieldErrors.bankCode?.[0],
              account: cause.fieldErrors.accountNumber?.[0],
              narration: cause.fieldErrors.narration?.[0],
              form: cause.fieldErrors._?.[0],
            };
            if (next.name || next.category || next.bank || next.account || next.narration || next.form) {
              setErrors(next);
            } else {
              setErrors({ form: cause.message });
            }
          } else {
            setErrors({ form: errorMessage(cause) });
          }
        } finally {
          setPending(false);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor={ids.name} className="mb-1.5 block text-sm font-medium">
            Beneficiary Name <span aria-hidden className="text-destructive">*</span>
          </Label>
          <Input
            id={ids.name}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              clearError("name");
            }}
            maxLength={80}
            placeholder="e.g. Funke Adebayo"
            aria-required="true"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? `${ids.name}-error` : undefined}
            className={cn("h-11 rounded-lg", errors.name && "border-destructive")}
          />
          <FieldError id={`${ids.name}-error`} message={errors.name} />
        </div>

        <div>
          <Label htmlFor={ids.bank} className="mb-1.5 block text-sm font-medium">
            Bank Name <span aria-hidden className="text-destructive">*</span>
          </Label>
          {banks.length > 0 ? (
            <Select
              id={ids.bank}
              value={bankCode}
              onChange={(event) => {
                setBankCode(event.target.value);
                clearError("bank");
              }}
              required
              aria-invalid={Boolean(errors.bank)}
              aria-describedby={`${ids.bank}-help${errors.bank ? ` ${ids.bank}-error` : ""}`}
              className={cn("h-11 rounded-lg", errors.bank && "border-destructive")}
            >
              {banks.map((bank) => (
                <option key={bank.code} value={bank.code}>
                  {bank.name}
                </option>
              ))}
            </Select>
          ) : (
            <Input
              id={ids.bank}
              value={bankCode}
              onChange={(event) => {
                setBankCode(event.target.value);
                clearError("bank");
              }}
              placeholder="e.g. 058"
              maxLength={10}
              inputMode="numeric"
              required
              aria-invalid={Boolean(errors.bank)}
              aria-describedby={`${ids.bank}-help${errors.bank ? ` ${ids.bank}-error` : ""}`}
              className={cn("h-11 rounded-lg", errors.bank && "border-destructive")}
            />
          )}
          <p id={`${ids.bank}-help`} className="mt-1.5 text-xs text-[#555653]">
            {banks.length > 0
              ? "We verify the account name with the bank before saving."
              : "The bank list is unavailable right now; enter the bank code. We still verify the account name before saving."}
          </p>
          <FieldError id={`${ids.bank}-error`} message={errors.bank} />
        </div>

        <div>
          <Label htmlFor={ids.account} className="mb-1.5 block text-sm font-medium">
            Account Number (10 Digits) <span aria-hidden className="text-destructive">*</span>
          </Label>
          <Input
            id={ids.account}
            value={accountNumber}
            onChange={(event) => {
              setAccountNumber(event.target.value.replace(/\D/g, ""));
              clearError("account");
            }}
            inputMode="numeric"
            pattern="\d{10}"
            maxLength={10}
            required
            placeholder="e.g. 1234567898"
            aria-invalid={Boolean(errors.account)}
            aria-describedby={errors.account ? `${ids.account}-error` : undefined}
            className={cn("h-11 rounded-lg font-mono", errors.account && "border-destructive")}
          />
          <FieldError id={`${ids.account}-error`} message={errors.account} />
        </div>

        <div>
          <Label htmlFor={ids.category} className="mb-1.5 block text-sm font-medium">
            Select Category
          </Label>
          <Select
            id={ids.category}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="h-11 rounded-lg"
          >
            {BENEFICIARY_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {categoryLabel(value)}
              </option>
            ))}
          </Select>
          <FieldError id={`${ids.category}-error`} message={errors.category} />
        </div>

        <div className="sm:col-span-2">
          <Label htmlFor={ids.narration} className="mb-1.5 block text-sm font-medium">
            Payment Narration / Reference Note{" "}
            <span className="font-normal text-[#555653]">(optional)</span>
          </Label>
          <Input
            id={ids.narration}
            value={narration}
            onChange={(event) => {
              setNarration(event.target.value);
              clearError("narration");
            }}
            maxLength={100}
            placeholder="e.g. Monthly support"
            aria-invalid={Boolean(errors.narration)}
            aria-describedby={errors.narration ? `${ids.narration}-error` : undefined}
            className={cn("h-11 rounded-lg", errors.narration && "border-destructive")}
          />
          <FieldError id={`${ids.narration}-error`} message={errors.narration} />
        </div>
      </div>

      {errors.form ? (
        <p role="alert" className="rounded-lg bg-[#fdecea] px-3.5 py-3 text-sm text-destructive">
          {errors.form}
        </p>
      ) : null}
      {success ? (
        <p
          role="status"
          className="flex items-start gap-2 rounded-lg bg-[#e9f8ec] px-3.5 py-3 text-sm text-[#0f7a1c]"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          {success}
        </p>
      ) : null}

      <Button type="submit" className="h-11 w-full rounded-lg text-sm" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {pending ? "Adding…" : "Add Beneficiary"}
      </Button>
    </form>
  );
}
