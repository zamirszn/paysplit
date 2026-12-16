"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { createAuthClient } from "better-auth/react";
import { Loader2 } from "lucide-react";

import { apiFetch, errorMessage, firstFieldError } from "@/lib/api";
import type { NotificationPreferencesView } from "@/server/services/notifications";
import type { ProfileView } from "@/server/services/profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

const COUNTRIES = [
  { code: "NG", label: "Nigeria" },
  { code: "GH", label: "Ghana" },
  { code: "KE", label: "Kenya" },
  { code: "ZA", label: "South Africa" },
  { code: "GB", label: "United Kingdom" },
  { code: "US", label: "United States" },
];

const authClient = createAuthClient();

export function ChangePasswordForm() {
  const ids = { current: useId(), next: useId() };
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        setSaved(false);
        try {
          const result = await authClient.changePassword({
            currentPassword,
            newPassword,
            revokeOtherSessions: true,
          });
          if (result.error) {
            setError(result.error.message ?? "Could not change your password.");
            return;
          }
          setCurrentPassword("");
          setNewPassword("");
          setSaved(true);
        } catch (cause) {
          setError(errorMessage(cause));
        } finally {
          setPending(false);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={ids.current} className="mb-1.5 block">Current password</Label>
          <Input
            id={ids.current}
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor={ids.next} className="mb-1.5 block">New password</Label>
          <Input
            id={ids.next}
            type="password"
            autoComplete="new-password"
            minLength={10}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        At least 10 characters with a letter and a number. Other sessions are signed out.
      </p>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {saved ? <p role="status" className="text-sm text-[#0f7a1c]">Password changed.</p> : null}
      <div className="flex justify-end">
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Change password
        </Button>
      </div>
    </form>
  );
}

export function PersonalDetailsForm({ profile }: { profile: ProfileView }) {
  const router = useRouter();
  const ids = { country: useId(), phone: useId(), firstName: useId(), lastName: useId(), email: useId() };
  const [country, setCountry] = useState(profile.country ?? "NG");
  const [phone, setPhone] = useState(profile.phone ?? "");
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
          await apiFetch("/api/me/profile", {
            method: "PUT",
            body: JSON.stringify({ country, phone }),
          });
          setSaved(true);
          router.refresh();
        } catch (cause) {
          setError(firstFieldError(cause, "phone") ?? errorMessage(cause));
        } finally {
          setPending(false);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={ids.firstName} className="mb-1.5 block">First name</Label>
          <Input id={ids.firstName} value={profile.firstName} readOnly disabled />
        </div>
        <div>
          <Label htmlFor={ids.lastName} className="mb-1.5 block">Last name</Label>
          <Input id={ids.lastName} value={profile.lastName} readOnly disabled />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={ids.email} className="mb-1.5 block">Email address</Label>
          <Input id={ids.email} value={profile.email} readOnly disabled />
        </div>
        <div>
          <Label htmlFor={ids.phone} className="mb-1.5 block">Phone number</Label>
          <Input
            id={ids.phone}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="+2348012345678"
            required
          />
        </div>
      </div>
      <div>
        <Label htmlFor={ids.country} className="mb-1.5 block">Country</Label>
        <Select id={ids.country} value={country} onChange={(event) => setCountry(event.target.value)}>
          {COUNTRIES.map((option) => (
            <option key={option.code} value={option.code}>{option.label}</option>
          ))}
        </Select>
        <p className="mt-1 text-xs text-muted-foreground">
          Your country decides which identity providers and banks we use.
        </p>
      </div>

      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {saved ? <p role="status" className="text-sm text-[#0f7a1c]">Profile saved.</p> : null}

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Save profile
        </Button>
      </div>
    </form>
  );
}

export function SalaryPlanForm({ expectedSalaryDay }: { expectedSalaryDay: number | null }) {
  const router = useRouter();
  const id = useId();
  const [day, setDay] = useState(expectedSalaryDay ?? 25);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        setSaved(false);
        try {
          await apiFetch("/api/me/salary-day", {
            method: "PUT",
            body: JSON.stringify({ expectedSalaryDay: day }),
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
      <div className="flex items-end gap-3">
        <div className="flex-1">
          <Label htmlFor={id} className="mb-1.5 block">Expected payday day of month</Label>
          <Select id={id} value={day} onChange={(event) => setDay(Number(event.target.value))}>
            {Array.from({ length: 31 }, (_, index) => index + 1).map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Save
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        This only drives reminders and the expected split date. It never triggers a transfer.
      </p>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {saved ? <p role="status" className="text-sm text-[#0f7a1c]">Payday updated.</p> : null}
    </form>
  );
}

const PREFERENCE_ROWS = [
  { key: "emailSalaryReceived", label: "Email me when my salary is received" },
  { key: "emailTransferSucceeded", label: "Email me when a transfer succeeds" },
  { key: "emailTransferFailed", label: "Email me when a transfer fails or is reversed" },
  { key: "emailMonthlySummary", label: "Email me a monthly split summary" },
] as const;

type PreferenceKey = (typeof PREFERENCE_ROWS)[number]["key"];

export function NotificationPreferencesForm({
  initial,
}: {
  initial: NotificationPreferencesView;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<PreferenceKey, boolean>>({
    emailSalaryReceived: initial.emailSalaryReceived,
    emailTransferSucceeded: initial.emailTransferSucceeded,
    emailTransferFailed: initial.emailTransferFailed,
    emailMonthlySummary: initial.emailMonthlySummary,
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-border">
        {PREFERENCE_ROWS.map((row) => (
          <li key={row.key} className="flex items-center justify-between gap-4 py-3">
            <span className="text-sm">{row.label}</span>
            <Switch
              label={row.label}
              checked={values[row.key]}
              onCheckedChange={(checked) => {
                setSaved(false);
                setValues((current) => ({ ...current, [row.key]: checked }));
              }}
            />
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        In-app notifications are always kept. Identity and security notices are always emailed.
      </p>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {saved ? <p role="status" className="text-sm text-[#0f7a1c]">Preferences saved.</p> : null}
      <div className="flex justify-end">
        <Button
          type="button"
          disabled={pending}
          onClick={async () => {
            setPending(true);
            setError(null);
            setSaved(false);
            try {
              await apiFetch("/api/me/notification-preferences", {
                method: "PUT",
                body: JSON.stringify(values),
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
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Save preferences
        </Button>
      </div>
    </div>
  );
}
