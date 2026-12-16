"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Loader2 } from "lucide-react";

import { apiFetch, errorMessage } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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
  const ids = { first: useId(), last: useId(), phone: useId(), email: useId() };
  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [phone, setPhone] = useState(initialPhone ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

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
              firstName,
              lastName,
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
          <Label htmlFor={ids.first} className="mb-1.5 block">First name</Label>
          <Input id={ids.first} value={firstName} onChange={(event) => setFirstName(event.target.value)} required maxLength={50} />
        </div>
        <div>
          <Label htmlFor={ids.last} className="mb-1.5 block">Last name</Label>
          <Input id={ids.last} value={lastName} onChange={(event) => setLastName(event.target.value)} required maxLength={50} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={ids.email} className="mb-1.5 block">Email</Label>
          <Input id={ids.email} value={email} readOnly disabled />
        </div>
        <div>
          <Label htmlFor={ids.phone} className="mb-1.5 block">Phone</Label>
          <Input id={ids.phone} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+2348012345678" maxLength={20} />
        </div>
      </div>

      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {saved ? <p role="status" className="text-sm text-[#0f7a1c]">Admin profile saved. The change is audit-logged.</p> : null}

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Save profile
        </Button>
      </div>
    </form>
  );
}
