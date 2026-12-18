"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Loader2 } from "lucide-react";

import { ApiError, apiFetch, errorMessage } from "@/lib/api";
import { nairaInputToMinor } from "@/lib/format";
import { cn } from "@/lib/utils";
import { WALLET_CATEGORIES, categoryLabel } from "@/components/app/category";
import type { WalletView } from "@/server/services/wallets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

interface FieldErrors {
  name?: string;
  target?: string;
  description?: string;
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

export function WalletForm() {
  const router = useRouter();
  const ids = {
    name: useId(),
    category: useId(),
    target: useId(),
    noTarget: useId(),
    description: useId(),
  };
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("SAVINGS");
  const [target, setTarget] = useState("");
  const [noTarget, setNoTarget] = useState(false);
  const [description, setDescription] = useState("");
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});

  function clearError(field: keyof FieldErrors) {
    setErrors((current) => {
      if (!current[field]) return current;
      return { ...current, [field]: undefined };
    });
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-[0_8px_30px_rgba(0,0,0,0.06)]">
      <div className="border-b border-border bg-gradient-to-b from-[#e9eef2] via-[#f6f8f9] to-white px-5 py-6 text-center sm:px-6">
        <h1 className="text-xl font-semibold tracking-[-0.01em] text-foreground">Create Wallet</h1>
        <p className="mx-auto mt-1 max-w-md text-sm text-[#555653]">
          Give this slice of your salary a name and, optionally, a savings target.
        </p>
      </div>

      <form
        noValidate
        className="px-5 py-6 sm:px-6"
        onSubmit={async (event) => {
          event.preventDefault();
          setErrors({});

          const nextErrors: FieldErrors = {};
          if (!name.trim()) nextErrors.name = "Enter a wallet name.";
          else if (name.trim().length > 80) nextErrors.name = "Keep the wallet name under 80 characters.";

          let targetMinor: bigint | null = null;
          if (!noTarget && target.trim()) {
            targetMinor = nairaInputToMinor(target);
            if (targetMinor === null) {
              nextErrors.target = "Enter a valid amount, e.g. 250000 or 250000.00.";
            } else if (targetMinor <= 0n) {
              nextErrors.target = "The target amount must be greater than zero.";
            }
          }
          if (description.length > 500) {
            nextErrors.description = "Keep the description under 500 characters.";
          }

          if (Object.keys(nextErrors).length > 0) {
            setErrors(nextErrors);
            return;
          }

          setPending(true);
          try {
            const result = await apiFetch<{ wallet: WalletView }>("/api/wallets", {
              method: "POST",
              body: JSON.stringify({
                name: name.trim(),
                category,
                ...(targetMinor !== null ? { targetMinor: targetMinor.toString() } : {}),
                ...(description.trim() ? { description: description.trim() } : {}),
              }),
            });
            router.push(`/destinations/wallets/${result.wallet.id}?notice=created`);
            router.refresh();
          } catch (cause) {
            if (cause instanceof ApiError) {
              const next: FieldErrors = {
                name: cause.fieldErrors.name?.[0],
                target: cause.fieldErrors.targetMinor?.[0],
                description: cause.fieldErrors.description?.[0],
                form: cause.fieldErrors._?.[0],
              };
              if (next.name || next.target || next.description || next.form) {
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
        <div>
          <Label htmlFor={ids.name} className="mb-1.5 block text-sm font-medium">
            Wallet Name <span aria-hidden className="text-destructive">*</span>
          </Label>
          <Input
            id={ids.name}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              clearError("name");
            }}
            maxLength={80}
            placeholder="e.g. Children School Fees"
            aria-required="true"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? `${ids.name}-error` : undefined}
            className={cn("h-12 rounded-lg text-[15px]", errors.name && "border-destructive")}
          />
          <FieldError id={`${ids.name}-error`} message={errors.name} />
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor={ids.category} className="mb-1.5 block text-sm font-medium">
              Select Category
            </Label>
            <Select
              id={ids.category}
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="h-12 rounded-lg text-[15px]"
            >
              {WALLET_CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {categoryLabel(value)}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor={ids.target} className="mb-1.5 block text-sm font-medium">
              Budget Target Amount (₦){" "}
              <span className="font-normal text-[#555653]">(optional)</span>
            </Label>
            <div className="relative">
              <span
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#555653]"
                aria-hidden
              >
                ₦
              </span>
              <Input
                id={ids.target}
                inputMode="decimal"
                value={target}
                onChange={(event) => {
                  setTarget(event.target.value);
                  clearError("target");
                }}
                placeholder={noTarget ? "No target set" : "e.g. 1,500,000"}
                disabled={noTarget}
                aria-invalid={Boolean(errors.target)}
                aria-describedby={`${ids.target}-help${errors.target ? ` ${ids.target}-error` : ""}`}
                className={cn(
                  "h-12 rounded-lg pl-8 text-[15px]",
                  errors.target && "border-destructive",
                )}
              />
            </div>
            <label
              htmlFor={ids.noTarget}
              className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs text-[#555653]"
            >
              <input
                id={ids.noTarget}
                type="checkbox"
                checked={noTarget}
                onChange={(event) => {
                  setNoTarget(event.target.checked);
                  if (event.target.checked) {
                    setTarget("");
                    clearError("target");
                  }
                }}
                className="size-4 rounded border-border accent-primary"
              />
              No targeted amount
            </label>
            <p id={`${ids.target}-help`} className="text-xs text-[#555653]">
              Progress is informational only. We never move money automatically to hit a target.
            </p>
            <FieldError id={`${ids.target}-error`} message={errors.target} />
          </div>
        </div>

        <div className="mt-5">
          <Label htmlFor={ids.description} className="mb-1.5 block text-sm font-medium">
            Description <span className="font-normal text-[#555653]">(optional)</span>
          </Label>
          <Textarea
            id={ids.description}
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              clearError("description");
            }}
            maxLength={500}
            placeholder="What is this wallet for?"
            aria-invalid={Boolean(errors.description)}
            aria-describedby={errors.description ? `${ids.description}-error` : undefined}
            className={cn("rounded-lg", errors.description && "border-destructive")}
          />
          <FieldError id={`${ids.description}-error`} message={errors.description} />
        </div>

        {errors.form ? (
          <p
            role="alert"
            className="mt-5 rounded-lg bg-[#fdecea] px-3.5 py-3 text-sm text-destructive"
          >
            {errors.form}
          </p>
        ) : null}

        <div className="mt-6 flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            className="h-14 flex-1 rounded-lg text-sm"
            onClick={() => router.push("/destinations")}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button type="submit" className="h-14 flex-1 rounded-lg text-sm" disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {pending ? "Creating…" : "Create Wallet"}
          </Button>
        </div>
      </form>
    </div>
  );
}
