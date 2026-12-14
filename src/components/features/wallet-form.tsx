"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Loader2 } from "lucide-react";

import { apiFetch, errorMessage, firstFieldError } from "@/lib/api";
import { nairaInputToMinor } from "@/lib/format";
import { WALLET_CATEGORIES, categoryLabel } from "@/components/app/category";
import type { WalletView } from "@/server/services/wallets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export function WalletForm() {
  const router = useRouter();
  const ids = {
    name: useId(),
    category: useId(),
    target: useId(),
    description: useId(),
  };
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("SAVINGS");
  const [target, setTarget] = useState("");
  const [description, setDescription] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const targetMinor = target.trim() ? nairaInputToMinor(target) : undefined;
  const targetInvalid = target.trim().length > 0 && targetMinor === null;

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        if (targetInvalid) {
          setError("Enter the target as a whole amount, e.g. 250000 or 250000.00.");
          return;
        }
        setPending(true);
        try {
          const result = await apiFetch<{ wallet: WalletView }>("/api/wallets", {
            method: "POST",
            body: JSON.stringify({
              name,
              category,
              ...(targetMinor !== undefined && targetMinor !== null
                ? { targetMinor: targetMinor.toString() }
                : {}),
              ...(description.trim() ? { description: description.trim() } : {}),
            }),
          });
          router.push(`/destinations/wallets/${result.wallet.id}`);
          router.refresh();
        } catch (cause) {
          setError(firstFieldError(cause, "name") ?? errorMessage(cause));
        } finally {
          setPending(false);
        }
      }}
    >
      <div>
        <Label htmlFor={ids.name} className="mb-1.5 block">Wallet name</Label>
        <Input
          id={ids.name}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={80}
          required
          placeholder="e.g. Dec Trip Fund"
          aria-invalid={Boolean(error)}
        />
      </div>

      <div>
        <Label htmlFor={ids.category} className="mb-1.5 block">Category</Label>
        <Select id={ids.category} value={category} onChange={(event) => setCategory(event.target.value)}>
          {WALLET_CATEGORIES.map((value) => (
            <option key={value} value={value}>{categoryLabel(value)}</option>
          ))}
        </Select>
      </div>

      <div>
        <Label htmlFor={ids.target} className="mb-1.5 block">
          Savings target <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id={ids.target}
          inputMode="decimal"
          value={target}
          onChange={(event) => setTarget(event.target.value)}
          placeholder="250000"
          aria-describedby={`${ids.target}-help`}
          aria-invalid={targetInvalid}
        />
        <p id={`${ids.target}-help`} className="mt-1 text-xs text-muted-foreground">
          Progress is informational only. We never move money automatically to hit a target.
        </p>
      </div>

      <div>
        <Label htmlFor={ids.description} className="mb-1.5 block">
          Description <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id={ids.description}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={500}
          placeholder="What is this wallet for?"
        />
      </div>

      {error ? (
        <p role="alert" className="rounded-lg bg-[#fdecea] px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => router.back()} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Create wallet
        </Button>
      </div>
    </form>
  );
}
