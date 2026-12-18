"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  Loader2,
  ShieldAlert,
  Users,
  Wallet,
} from "lucide-react";

import { ApiError, apiFetch, errorMessage } from "@/lib/api";
import { naira, nairaInputToMinor, percentInputToBps } from "@/lib/format";
import { cn } from "@/lib/utils";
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
  destinationLabel?: string;
  method: "FIXED" | "PERCENT";
  fixedValue: string;
  percentValue: string;
  priority: number;
  status?: string;
}

interface FieldErrors {
  name?: string;
  priority?: string;
  destination?: string;
  value?: string;
  form?: string;
}

interface SavedDraft {
  kind: "kyc" | "email" | "other";
  title: string;
  message: string;
  href: string;
  linkLabel: string;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-xs font-medium text-destructive">
      {message}
    </p>
  );
}

export function RuleForm({
  wallets,
  beneficiaries,
  initial,
  canActivate = true,
  activationNextHref = "/onboarding",
}: {
  wallets: WalletView[];
  beneficiaries: BeneficiaryView[];
  initial?: RuleFormValues;
  canActivate?: boolean;
  activationNextHref?: string;
}) {
  const router = useRouter();
  const ids = {
    name: useId(),
    priority: useId(),
    destinationType: useId(),
    destination: useId(),
    method: useId(),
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
  const [method, setMethod] = useState<"FIXED" | "PERCENT">(initial?.method ?? "FIXED");
  const [fixedValue, setFixedValue] = useState(initial?.fixedValue ?? "");
  const [percentValue, setPercentValue] = useState(initial?.percentValue ?? "");
  const [priority, setPriority] = useState(initial?.priority ?? 10);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [savedDraft, setSavedDraft] = useState<SavedDraft | null>(null);

  function clearError(field: keyof FieldErrors) {
    setErrors((current) => {
      if (!current[field]) return current;
      return { ...current, [field]: undefined };
    });
  }

  const walletOptions = wallets.map((wallet) => ({
    id: wallet.id,
    label: `${wallet.name} (current bal: ${naira(wallet.balanceMinor)})`,
  }));
  if (
    editing &&
    initial?.walletId &&
    !walletOptions.some((option) => option.id === initial.walletId)
  ) {
    walletOptions.unshift({
      id: initial.walletId,
      label: `${initial.destinationLabel ?? "Current wallet"} (current)`,
    });
  }

  const beneficiaryOptions = beneficiaries.map((beneficiary) => ({
    id: beneficiary.id,
    label: `${beneficiary.name} · ${beneficiary.bankName} ${beneficiary.accountNumberMasked}`,
  }));
  if (
    editing &&
    initial?.beneficiaryId &&
    !beneficiaryOptions.some((option) => option.id === initial.beneficiaryId)
  ) {
    beneficiaryOptions.unshift({
      id: initial.beneficiaryId,
      label: `${initial.destinationLabel ?? "Current beneficiary"} (current)`,
    });
  }

  const destinationOptions = destinationType === "WALLET" ? walletOptions : beneficiaryOptions;
  const destinationValue = destinationType === "WALLET" ? walletId : beneficiaryId;
  const destinationMissing = !destinationValue;
  const hasDestinationChoices = editing || destinationOptions.length > 0;
  const verifyLabel = activationNextHref.startsWith("/verify-email")
    ? "Verify email"
    : "Verify identity";

  function changeDestinationType(next: "WALLET" | "BENEFICIARY") {
    if (editing) return;
    setDestinationType(next);
    if (next === "WALLET" && !walletId && wallets[0]) setWalletId(wallets[0].id);
    if (next === "BENEFICIARY" && !beneficiaryId && beneficiaries[0]) {
      setBeneficiaryId(beneficiaries[0].id);
    }
    clearError("destination");
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-[0_8px_30px_rgba(0,0,0,0.06)] sm:rounded-2xl">
      <div className="border-b border-border bg-gradient-to-b from-[#e9eef2] via-[#f6f8f9] to-white px-5 py-5 text-center sm:px-6 sm:py-6">
        <h1 className="text-xl font-semibold tracking-[-0.01em] text-foreground">
          {editing ? "Edit Split Rule" : "Create Split Rule"}
        </h1>
        <p className="mx-auto mt-1 max-w-md text-sm text-[#555653]">
          {editing
            ? "Update how incoming salary is distributed by this rule."
            : "Configure automatic distribution of incoming funds according"}
        </p>
      </div>

      <form
        noValidate
        className="px-5 py-6 sm:px-6"
        onSubmit={async (event) => {
          event.preventDefault();
          if (savedDraft) return;
          setErrors({});

          const nextErrors: FieldErrors = {};
          const trimmedName = name.trim();
          if (!trimmedName) nextErrors.name = "Enter a name for this rule.";
          else if (trimmedName.length > 80) nextErrors.name = "Keep the rule name under 80 characters.";
          if (!Number.isInteger(priority) || priority < 1 || priority > 10) {
            nextErrors.priority = "Choose a priority from 1 to 10.";
          }
          if (destinationMissing) {
            nextErrors.destination =
              destinationType === "WALLET"
                ? "Create a wallet first, then choose it as the destination."
                : "Add a beneficiary first, then choose it as the destination.";
          }
          const fixedMinor = nairaInputToMinor(fixedValue);
          const percentBps = percentInputToBps(percentValue);
          if (method === "FIXED") {
            if (!fixedValue.trim()) nextErrors.value = "Enter a fixed amount.";
            else if (fixedMinor === null) {
              nextErrors.value = "Enter a valid amount, e.g. 30000 or 30000.00.";
            } else if (fixedMinor <= 0n) {
              nextErrors.value = "Fixed amount must be greater than zero.";
            }
          } else if (!percentValue.trim()) {
            nextErrors.value = "Enter a percentage of your salary.";
          } else if (percentBps === null) {
            nextErrors.value = "Enter a valid percentage, e.g. 15 or 12.5.";
          } else if (percentBps < 1 || percentBps > 10_000) {
            nextErrors.value = "Enter a percentage between 0.01% and 100%.";
          }

          if (Object.keys(nextErrors).length > 0) {
            setErrors(nextErrors);
            return;
          }

          setPending(true);
          try {
            if (editing) {
              await apiFetch<{ rule: SplitRuleView }>(`/api/rules/${initial!.id}`, {
                method: "PATCH",
                body: JSON.stringify({
                  name: trimmedName,
                  method,
                  priority,
                  ...(method === "FIXED"
                    ? { fixedMinor: (fixedMinor as bigint).toString(), percentBps: null }
                    : { percentBps: percentBps as number, fixedMinor: null }),
                }),
              });
              router.push("/rules?notice=rule-updated");
              router.refresh();
              return;
            }

            const created = await apiFetch<{ rule: SplitRuleView }>("/api/rules", {
              method: "POST",
              body: JSON.stringify({
                name: trimmedName,
                destinationType,
                ...(destinationType === "WALLET" ? { walletId } : { beneficiaryId }),
                method,
                ...(method === "FIXED"
                  ? { fixedMinor: (fixedMinor as bigint).toString() }
                  : { percentBps: percentBps as number }),
                priority,
              }),
            });

            try {
              await apiFetch(`/api/rules/${created.rule.id}/activate`, { method: "POST" });
              router.push("/rules?notice=rule-created");
              router.refresh();
            } catch (activationCause) {
              if (
                activationCause instanceof ApiError &&
                (activationCause.code === "KYC_REQUIRED" ||
                  activationCause.code === "EMAIL_VERIFICATION_REQUIRED")
              ) {
                const emailBlocked = activationCause.code === "EMAIL_VERIFICATION_REQUIRED";
                setSavedDraft({
                  kind: emailBlocked ? "email" : "kyc",
                  title: emailBlocked ? "Email verification required" : "Identity verification required",
                  message: "Your rule was saved as a draft. Verify your account to activate it.",
                  href: emailBlocked ? "/verify-email" : activationNextHref,
                  linkLabel: emailBlocked ? "Verify email" : "Verify identity",
                });
              } else {
                setSavedDraft({
                  kind: "other",
                  title: "Rule saved as a draft",
                  message: `The rule was created, but activation did not complete: ${errorMessage(activationCause)}`,
                  href: "/rules",
                  linkLabel: "Go to split rules",
                });
              }
            }
          } catch (cause) {
            if (cause instanceof ApiError) {
              const next: FieldErrors = {
                name: cause.fieldErrors.name?.[0],
                priority: cause.fieldErrors.priority?.[0],
                destination:
                  cause.fieldErrors.destination?.[0] ??
                  cause.fieldErrors.walletId?.[0] ??
                  cause.fieldErrors.beneficiaryId?.[0],
                value: cause.fieldErrors.fixedMinor?.[0] ?? cause.fieldErrors.percentBps?.[0],
                form: cause.fieldErrors._?.[0],
              };
              if (cause.code === "KYC_REQUIRED") {
                next.form = "Complete identity verification to activate split rules.";
              } else if (cause.code === "RULE_EXISTS_FOR_DESTINATION") {
                next.form = cause.message;
              } else if (
                !next.name &&
                !next.priority &&
                !next.destination &&
                !next.value &&
                !next.form
              ) {
                next.form = cause.message;
              }
              setErrors(next);
            } else {
              setErrors({ form: errorMessage(cause) });
            }
          } finally {
            setPending(false);
          }
        }}
      >
        {savedDraft ? (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-[#f3c6be] bg-[#fdecea] p-4 text-sm text-[#8a2a1c]"
          >
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
              <div className="space-y-1.5">
                <p className="font-semibold">{savedDraft.title}</p>
                <p>{savedDraft.message}</p>
                <div className="flex flex-wrap gap-2 pt-1.5">
                  <Link
                    href={savedDraft.href}
                    className="inline-flex min-h-11 items-center rounded-md bg-[#c93f2b] px-3.5 text-sm font-medium text-white hover:bg-[#b23523] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    {savedDraft.linkLabel}
                  </Link>
                  {savedDraft.href !== "/rules" ? (
                    <Link
                      href="/rules"
                      className="inline-flex min-h-11 items-center rounded-md border border-[#e4b4ab] px-3.5 text-sm font-medium text-[#8a2a1c] hover:bg-white/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                    >
                      Go to split rules
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        ) : !editing && !canActivate ? (
          <div className="mb-5 rounded-xl border border-[#bfdcf5] bg-[#ebf6fe] p-3.5 text-sm text-[#144362]">
            <p className="font-medium">Identity verification is needed to activate rules.</p>
            <p className="mt-0.5 text-xs text-[#323232]">
              You can configure the rule now; activation requires an approved KYC.{" "}
              <Link
                href={activationNextHref}
                className="font-medium text-primary underline underline-offset-2"
              >
                {verifyLabel}
              </Link>
            </p>
          </div>
        ) : null}

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor={ids.name} className="mb-1.5 block text-sm font-medium">
              Rule Name <span aria-hidden className="text-destructive">*</span>
            </Label>
            <Input
              id={ids.name}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                clearError("name");
              }}
              maxLength={80}
              placeholder="e.g. Emergency Buffer"
              aria-required="true"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? `${ids.name}-error` : undefined}
              className={cn("h-12 rounded-lg text-[15px]", errors.name && "border-destructive")}
            />
            <FieldError id={`${ids.name}-error`} message={errors.name} />
          </div>

          <div>
            <Label htmlFor={ids.priority} className="mb-1.5 block text-sm font-medium">
              Priority
            </Label>
            <div className="relative">
              <Select
                id={ids.priority}
                value={priority}
                onChange={(event) => {
                  setPriority(Number(event.target.value));
                  clearError("priority");
                }}
                aria-invalid={Boolean(errors.priority)}
                aria-describedby={`${ids.priority}-help${errors.priority ? ` ${ids.priority}-error` : ""}`}
                className="h-12 appearance-none rounded-lg pr-9 text-[15px]"
              >
                {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </Select>
              <ChevronDown
                className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-[#555653]"
                aria-hidden
              />
            </div>
            <p id={`${ids.priority}-help`} className="mt-1.5 text-xs text-[#555653]">
              1 runs first, 10 runs last.
            </p>
            <FieldError id={`${ids.priority}-error`} message={errors.priority} />
          </div>
        </div>

        <fieldset
          className="mt-5"
          disabled={editing}
          aria-describedby={editing ? `${ids.destinationType}-locked` : undefined}
        >
          <legend className="mb-1.5 text-sm font-medium">
            Destination Type <span aria-hidden className="text-destructive">*</span>
          </legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                {
                  value: "WALLET",
                  label: "Move to Wallet",
                  description: "Internal budget, savings account.",
                  icon: Wallet,
                },
                {
                  value: "BENEFICIARY",
                  label: "Send to Beneficiary",
                  description: "External bank payout",
                  icon: Users,
                },
              ] as const
            ).map((option) => {
              const selected = destinationType === option.value;
              const Icon = option.icon;
              return (
                <label
                  key={option.value}
                  className={cn(
                    "relative flex min-h-[68px] cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50",
                    selected
                      ? "border-[#171918] bg-white ring-1 ring-[#171918]"
                      : "border-[#d7d7d7] bg-white hover:border-[#9a9a9a]",
                    editing && "cursor-not-allowed opacity-70",
                  )}
                >
                  <input
                    type="radio"
                    name={ids.destinationType}
                    value={option.value}
                    checked={selected}
                    onChange={() => changeDestinationType(option.value)}
                    disabled={editing}
                    className="sr-only"
                  />
                  <span
                    className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#f2f3f5] text-[#323232]"
                    aria-hidden
                  >
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-foreground">
                      {option.label}
                    </span>
                    <span className="mt-0.5 block text-xs text-[#555653]">
                      {option.description}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-5 shrink-0 place-items-center rounded-full border-2",
                      selected ? "border-[#171918]" : "border-[#c2c2c2]",
                    )}
                  >
                    {selected ? <span className="size-2.5 rounded-full bg-[#171918]" /> : null}
                  </span>
                </label>
              );
            })}
          </div>
          {editing ? (
            <p id={`${ids.destinationType}-locked`} className="mt-2 text-xs text-[#555653]">
              Destination can&apos;t be changed after creation. Delete and recreate the rule to use
              a different destination.
            </p>
          ) : null}
          <FieldError id={`${ids.destinationType}-error`} message={errors.destination} />
        </fieldset>

        <div className="mt-5">
          <Label htmlFor={ids.destination} className="mb-1.5 block text-sm font-medium">
            {destinationType === "WALLET" ? "Select Wallet" : "Select Beneficiary"}{" "}
            <span aria-hidden className="text-destructive">*</span>
          </Label>
          {hasDestinationChoices ? (
            <div className="relative">
              <Select
                id={ids.destination}
                value={destinationValue}
                onChange={(event) => {
                  if (destinationType === "WALLET") setWalletId(event.target.value);
                  else setBeneficiaryId(event.target.value);
                  clearError("destination");
                }}
                disabled={editing}
                aria-required="true"
                aria-invalid={Boolean(errors.destination)}
                aria-describedby={errors.destination ? `${ids.destination}-error` : undefined}
                className={cn(
                  "h-12 appearance-none rounded-lg pr-9 text-[15px]",
                  errors.destination && "border-destructive",
                )}
              >
                {destinationOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </Select>
              <ChevronDown
                className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-[#555653]"
                aria-hidden
              />
            </div>
          ) : destinationType === "WALLET" ? (
            <div className="rounded-xl border border-dashed border-[#d7d7d7] bg-[#f9f9f9] px-4 py-3 text-sm text-[#555653]">
              <p>No wallets yet. Create a wallet first to move salary into it.</p>
              <Link
                href="/destinations/wallets/new"
                className="mt-1 inline-flex min-h-11 items-center gap-1 font-medium text-primary hover:underline"
              >
                Create a wallet <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#d7d7d7] bg-[#f9f9f9] px-4 py-3 text-sm text-[#555653]">
              <p>No beneficiaries yet. Add a beneficiary first to send salary to their bank.</p>
              <Link
                href="/destinations?tab=beneficiaries"
                className="mt-1 inline-flex min-h-11 items-center gap-1 font-medium text-primary hover:underline"
              >
                Add a beneficiary <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          )}
          <FieldError id={`${ids.destination}-error`} message={errors.destination} />
        </div>

        <fieldset className="mt-5">
          <legend className="mb-1.5 text-sm font-medium">
            Allocation Method &amp; Value <span aria-hidden className="text-destructive">*</span>
          </legend>
          <div
            className="inline-flex rounded-xl bg-[#f2f3f5] p-1"
            role="group"
            aria-label="Allocation method"
          >
            {(
              [
                { value: "FIXED", label: "Fix Amount (₦)" },
                { value: "PERCENT", label: "Percentage (%)" },
              ] as const
            ).map((option) => {
              const active = method === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setMethod(option.value);
                    clearError("value");
                  }}
                  className={cn(
                    "min-h-11 rounded-lg px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:px-4",
                    active
                      ? "bg-white text-foreground shadow-sm"
                      : "text-[#5f5f5f] hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <div className="mt-3">
            <Label htmlFor={ids.value} className="sr-only">
              {method === "FIXED" ? "Fixed amount in naira" : "Percentage of salary"}
            </Label>
            <div className="relative">
              {method === "FIXED" ? (
                <span
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#555653]"
                  aria-hidden
                >
                  ₦
                </span>
              ) : null}
              <Input
                id={ids.value}
                inputMode="decimal"
                value={method === "FIXED" ? fixedValue : percentValue}
                onChange={(event) => {
                  if (method === "FIXED") setFixedValue(event.target.value);
                  else setPercentValue(event.target.value);
                  clearError("value");
                }}
                placeholder={method === "FIXED" ? "e.g. 30,000" : "e.g. 15"}
                aria-required="true"
                aria-invalid={Boolean(errors.value)}
                aria-describedby={`${ids.value}-help${errors.value ? ` ${ids.value}-error` : ""}`}
                className={cn(
                  "h-12 rounded-lg text-[15px]",
                  method === "FIXED" ? "pl-8" : "pr-8",
                  errors.value && "border-destructive",
                )}
              />
              {method === "PERCENT" ? (
                <span
                  className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-[#555653]"
                  aria-hidden
                >
                  %
                </span>
              ) : null}
            </div>
            <p id={`${ids.value}-help`} className="mt-1.5 text-xs text-[#555653]">
              {method === "PERCENT"
                ? "Calculated on the original salary credit and rounded down."
                : "Taken from available salary after higher-priority rules."}
            </p>
            <FieldError id={`${ids.value}-error`} message={errors.value} />
          </div>
        </fieldset>

        {errors.form ? (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2 rounded-lg bg-[#fdecea] px-3.5 py-3 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>{errors.form}</p>
          </div>
        ) : null}

        <div className="mt-6 border-t border-border pt-5">
          {savedDraft ? (
            <Button asChild className="h-14 w-full rounded-lg text-sm">
              <Link href="/rules">Go to split rules</Link>
            </Button>
          ) : (
            <Button type="submit" disabled={pending} className="h-14 w-full rounded-lg text-sm">
              {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {editing
                ? pending
                  ? "Saving…"
                  : "Save Changes"
                : pending
                  ? "Activating…"
                  : "Activate Split Rule"}
            </Button>
          )}
          <p className="mt-2.5 text-center text-xs text-[#555653]">
            {editing
              ? "Changes apply to the next salary split."
              : "Activating requires an approved KYC. Rules run in priority order, 1 first."}
          </p>
        </div>
      </form>
    </div>
  );
}
