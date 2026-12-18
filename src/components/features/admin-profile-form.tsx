"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { CircleAlert, Loader2 } from "lucide-react";

import { apiFetch, errorMessage } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const FIELD_CLASS = "h-12 rounded-lg border-[#d7d7d7] px-4 text-[15px] sm:h-[56px]";

export function AdminProfileForm({
  initialFirstName,
  initialLastName,
  initialPhone,
  email,
}: {
  initialFirstName: string;
  initialLastName: string;
  initialPhone: string | null;
  email: string;
}) {
  const router = useRouter();
  const ids = {
    first: useId(),
    last: useId(),
    phone: useId(),
    email: useId(),
    emailHint: useId(),
    phoneHint: useId(),
  };
  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [phone, setPhone] = useState(initialPhone ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function clearFeedback() {
    if (error) setError(null);
    if (saved) setSaved(false);
  }

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        setSaved(false);
        try {
          await apiFetch("/api/admin/me", {
            method: "PATCH",
            body: JSON.stringify({
              firstName: firstName.trim(),
              lastName: lastName.trim(),
              phone: phone.trim() ? phone.trim() : null,
            }),
          });
          setSaved(true);
          router.refresh();
        } catch (cause) {
          setError(errorMessage(cause));
        } finally {
          setPending(false);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={ids.first} className="mb-1.5 block text-sm font-medium text-[#323232]">
            First name
          </Label>
          <Input
            id={ids.first}
            autoComplete="given-name"
            value={firstName}
            onChange={(event) => {
              setFirstName(event.target.value);
              clearFeedback();
            }}
            required
            maxLength={50}
            disabled={pending}
            className={FIELD_CLASS}
          />
        </div>
        <div>
          <Label htmlFor={ids.last} className="mb-1.5 block text-sm font-medium text-[#323232]">
            Last name
          </Label>
          <Input
            id={ids.last}
            autoComplete="family-name"
            value={lastName}
            onChange={(event) => {
              setLastName(event.target.value);
              clearFeedback();
            }}
            required
            maxLength={50}
            disabled={pending}
            className={FIELD_CLASS}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={ids.email} className="mb-1.5 block text-sm font-medium text-[#323232]">
            Email address
          </Label>
          <Input
            id={ids.email}
            type="email"
            value={email}
            readOnly
            disabled
            aria-describedby={ids.emailHint}
            className={FIELD_CLASS}
          />
          <p id={ids.emailHint} className="mt-1.5 text-xs text-[#555653]">
            Managed by the authentication service.
          </p>
        </div>
        <div>
          <Label htmlFor={ids.phone} className="mb-1.5 block text-sm font-medium text-[#323232]">
            Phone Number
          </Label>
          <Input
            id={ids.phone}
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => {
              setPhone(event.target.value);
              clearFeedback();
            }}
            placeholder="+2348012345678"
            maxLength={20}
            disabled={pending}
            aria-describedby={ids.phoneHint}
            className={FIELD_CLASS}
          />
          <p id={ids.phoneHint} className="mt-1.5 text-xs text-[#555653]">
            Optional admin contact number.
          </p>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-[#fdecea] px-3 py-2.5 text-sm text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="rounded-lg bg-[#e9f8ec] px-3 py-2.5 text-sm text-[#0f7a1c]">
          Admin profile saved. The change is audit-logged.
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button type="submit" className="h-11 rounded-lg px-5" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {pending ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </form>
  );
}
