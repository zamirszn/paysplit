"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { createAuthClient } from "better-auth/react";
import {
  Eye,
  EyeOff,
  Loader2,
  MessageSquare,
  Smartphone,
  type LucideIcon,
} from "lucide-react";

import { apiFetch, errorMessage, firstFieldError } from "@/lib/api";
import type { NotificationPreferencesView } from "@/server/services/notifications";
import type { ProfileView } from "@/server/services/profile";
import { cn } from "@/lib/utils";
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

const DIAL_CODES: Record<string, string> = {
  NG: "+234",
  GH: "+233",
  KE: "+254",
  ZA: "+27",
  GB: "+44",
  US: "+1",
};

function splitPhone(phone: string | null, country: string): string {
  if (!phone) return "";
  const dial = DIAL_CODES[country] ?? "";
  if (dial && phone.startsWith(dial)) {
    return phone.slice(dial.length).replace(/^0+/, "");
  }
  return phone.replace(/^0+/, "");
}

function toE164(country: string, input: string): string {
  const dial = DIAL_CODES[country] ?? "";
  const trimmed = input.trim();
  if (trimmed.startsWith("+")) return trimmed.replace(/[\s().-]/g, "");
  const digits = trimmed.replace(/\D/g, "");
  if (country === "NG") {
    const national = digits.replace(/^0+/, "").replace(/^234/, "");
    return `+234${national}`;
  }
  if (dial && digits.startsWith(dial.slice(1))) return `+${digits}`;
  return `${dial}${digits}`;
}

function ordinal(value: number): string {
  const mod10 = value % 10;
  const mod100 = value % 100;
  if (mod10 === 1 && mod100 !== 11) return `${value}st`;
  if (mod10 === 2 && mod100 !== 12) return `${value}nd`;
  if (mod10 === 3 && mod100 !== 13) return `${value}rd`;
  return `${value}th`;
}

const authClient = createAuthClient();

export function ChangePasswordForm() {
  const ids = { current: useId(), next: useId(), panel: useId() };
  const [open, setOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-foreground">Password</p>
          <p className="mt-0.5 text-xs text-[#555653]">
            Changing your password signs out other sessions.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-11"
          aria-expanded={open}
          aria-controls={ids.panel}
          onClick={() => {
            setOpen((value) => !value);
            setError(null);
            setSaved(false);
          }}
        >
          Change password
        </Button>
      </div>

      {saved ? (
        <p role="status" className="mt-3 text-sm text-[#0f7a1c]">
          Password changed. Other sessions were signed out.
        </p>
      ) : null}

      {open ? (
        <form
          id={ids.panel}
          className="mt-4 space-y-4 rounded-xl border border-border bg-surface p-4"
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
              setShowCurrent(false);
              setShowNew(false);
              setOpen(false);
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
              <Label htmlFor={ids.current} className="mb-1.5 block">
                Current Password
              </Label>
              <div className="relative">
                <Input
                  id={ids.current}
                  type={showCurrent ? "text" : "password"}
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  required
                  className="h-11 pr-11"
                />
                <button
                  type="button"
                  aria-label={showCurrent ? "Hide current password" : "Show current password"}
                  aria-pressed={showCurrent}
                  onClick={() => setShowCurrent((value) => !value)}
                  className="absolute right-0 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-[#555653] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {showCurrent ? (
                    <EyeOff className="size-4" aria-hidden />
                  ) : (
                    <Eye className="size-4" aria-hidden />
                  )}
                </button>
              </div>
            </div>
            <div>
              <Label htmlFor={ids.next} className="mb-1.5 block">
                New Password
              </Label>
              <div className="relative">
                <Input
                  id={ids.next}
                  type={showNew ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={10}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                  className="h-11 pr-11"
                />
                <button
                  type="button"
                  aria-label={showNew ? "Hide new password" : "Show new password"}
                  aria-pressed={showNew}
                  onClick={() => setShowNew((value) => !value)}
                  className="absolute right-0 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-[#555653] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {showNew ? (
                    <EyeOff className="size-4" aria-hidden />
                  ) : (
                    <Eye className="size-4" aria-hidden />
                  )}
                </button>
              </div>
            </div>
          </div>
          <p className="text-xs text-[#555653]">
            At least 10 characters with a letter and a number. Other sessions are signed out.
          </p>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              className="h-11"
              onClick={() => {
                setOpen(false);
                setError(null);
                setCurrentPassword("");
                setNewPassword("");
              }}
            >
              Cancel
            </Button>
            <Button type="submit" className="h-11" disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              Change Password
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

export function PersonalDetailsForm({ profile }: { profile: ProfileView }) {
  const router = useRouter();
  const ids = {
    country: useId(),
    phone: useId(),
    firstName: useId(),
    lastName: useId(),
    email: useId(),
    phoneHint: useId(),
  };
  const [country, setCountry] = useState(profile.country ?? "NG");
  const [phone, setPhone] = useState(() =>
    splitPhone(profile.phone, profile.country ?? "NG"),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const dial = DIAL_CODES[country] ?? "+234";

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
            body: JSON.stringify({ country, phone: toE164(country, phone) }),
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
          <Label htmlFor={ids.firstName} className="mb-1.5 block">
            First name
          </Label>
          <Input
            id={ids.firstName}
            value={profile.firstName}
            readOnly
            aria-readonly="true"
            className="h-11 bg-surface"
          />
        </div>
        <div>
          <Label htmlFor={ids.lastName} className="mb-1.5 block">
            Last name
          </Label>
          <Input
            id={ids.lastName}
            value={profile.lastName}
            readOnly
            aria-readonly="true"
            className="h-11 bg-surface"
          />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={ids.email} className="mb-1.5 block">
            Email address
          </Label>
          <Input
            id={ids.email}
            value={profile.email}
            readOnly
            aria-readonly="true"
            className="h-11 bg-surface"
          />
        </div>
        <div>
          <Label htmlFor={ids.phone} className="mb-1.5 block">
            Phone Number
          </Label>
          <div className="flex h-11 items-center rounded-lg border border-input bg-white focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30">
            <span
              aria-hidden
              className="flex h-full items-center border-r border-input px-3 text-sm text-[#555653]"
            >
              {dial}
            </span>
            <input
              id={ids.phone}
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="803 456 7890"
              required
              aria-describedby={ids.phoneHint}
              aria-invalid={error ? true : undefined}
              className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <p id={ids.phoneHint} className="mt-1 text-xs text-[#555653]">
            Enter your number without the country code; {dial} is added automatically.
          </p>
        </div>
      </div>
      <div className="max-w-xs">
        <Label htmlFor={ids.country} className="mb-1.5 block">
          Country
        </Label>
        <Select
          id={ids.country}
          value={country}
          onChange={(event) => setCountry(event.target.value)}
          className="h-11"
        >
          {COUNTRIES.map((option) => (
            <option key={option.code} value={option.code}>
              {option.label}
            </option>
          ))}
        </Select>
      </div>
      <p className="text-xs text-[#555653]">
        Name and email are fixed after registration. Your country decides which identity
        providers and banks we use.
      </p>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-[#0f7a1c]">
          Profile saved.
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button type="submit" className="h-11" disabled={pending}>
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
      className="space-y-4"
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
      <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <Label htmlFor={id} className="mb-1.5 block">
            Expected Payday Day of Month
          </Label>
          <Select
            id={id}
            value={day}
            onChange={(event) => setDay(Number(event.target.value))}
            className="h-11"
          >
            {Array.from({ length: 31 }, (_, index) => index + 1).map((value) => (
              <option key={value} value={value}>
                {ordinal(value)}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="outline" className="h-11" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Save
        </Button>
      </div>
      <p className="text-xs text-[#555653]">
        Your employer and monthly salary are detected automatically from credits to your
        dedicated salary account. This day only drives reminders and the expected split date — it
        never triggers a transfer.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-[#0f7a1c]">
          Payday updated.
        </p>
      ) : null}
    </form>
  );
}

const PREFERENCE_ROWS = [
  {
    key: "emailSalaryReceived",
    title: "Salary received",
    description: "Email me when my salary is received",
  },
  {
    key: "emailTransferSucceeded",
    title: "Successful transfers",
    description: "Email me when a transfer succeeds",
  },
  {
    key: "emailTransferFailed",
    title: "Failed or reversed transfers",
    description: "Email me when a transfer fails or is reversed",
  },
  {
    key: "emailMonthlySummary",
    title: "Monthly split summary",
    description: "Email me a monthly split summary",
  },
] as const;

type PreferenceKey = (typeof PREFERENCE_ROWS)[number]["key"];

type NotificationTab = "push" | "sms" | "email";

const NOTIFICATION_TABS: Array<{ key: NotificationTab; label: string }> = [
  { key: "push", label: "Push Notifications" },
  { key: "sms", label: "SMS Alerts" },
  { key: "email", label: "Email Notifications" },
];

const UNSUPPORTED_CHANNELS: Record<
  Exclude<NotificationTab, "email">,
  { icon: LucideIcon; title: string; body: string }
> = {
  push: {
    icon: Smartphone,
    title: "Push notifications aren't available yet",
    body: "In-app notifications always appear in your inbox. Push delivery is coming soon.",
  },
  sms: {
    icon: MessageSquare,
    title: "SMS alerts aren't available yet",
    body: "We notify you in-app and by email for now. SMS delivery is coming soon.",
  },
};

export function NotificationPreferencesForm({
  initial,
}: {
  initial: NotificationPreferencesView;
}) {
  const router = useRouter();
  const baseId = useId();
  const tabRefs = useRef<Record<NotificationTab, HTMLButtonElement | null>>({
    push: null,
    sms: null,
    email: null,
  });
  const [tab, setTab] = useState<NotificationTab>("email");
  const [values, setValues] = useState<Record<PreferenceKey, boolean>>({
    emailSalaryReceived: initial.emailSalaryReceived,
    emailTransferSucceeded: initial.emailTransferSucceeded,
    emailTransferFailed: initial.emailTransferFailed,
    emailMonthlySummary: initial.emailMonthlySummary,
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % NOTIFICATION_TABS.length;
    else if (event.key === "ArrowLeft")
      nextIndex = (index - 1 + NOTIFICATION_TABS.length) % NOTIFICATION_TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = NOTIFICATION_TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextKey = NOTIFICATION_TABS[nextIndex]!.key;
    setTab(nextKey);
    tabRefs.current[nextKey]?.focus();
  }

  const panelId = `${baseId}-panel`;

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Notification channels"
        className="inline-flex max-w-full flex-wrap gap-1 rounded-xl bg-surface p-1"
      >
        {NOTIFICATION_TABS.map((item, index) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              ref={(node) => {
                tabRefs.current[item.key] = node;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${item.key}`}
              aria-selected={active}
              aria-controls={panelId}
              tabIndex={active ? 0 : -1}
              onClick={() => setTab(item.key)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
              className={cn(
                "inline-flex h-11 items-center rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                active
                  ? "bg-white text-primary shadow-sm"
                  : "text-[#555653] hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${tab}`}
        tabIndex={0}
        className="rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {tab === "email" ? (
          <div className="space-y-4">
            <ul className="divide-y divide-border">
              {PREFERENCE_ROWS.map((row) => {
                const switchId = `${baseId}-${row.key}`;
                return (
                  <li key={row.key} className="flex items-center justify-between gap-4 py-3">
                    <label htmlFor={switchId} className="min-w-0 flex-1 cursor-pointer">
                      <span className="block text-sm font-medium text-foreground">
                        {row.title}
                      </span>
                      <span className="mt-0.5 block text-xs text-[#555653]">
                        {row.description}
                      </span>
                    </label>
                    <Switch
                      id={switchId}
                      label={row.description}
                      checked={values[row.key]}
                      onCheckedChange={(checked) => {
                        setSaved(false);
                        setValues((current) => ({ ...current, [row.key]: checked }));
                      }}
                    />
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-[#555653]">
              In-app notifications are always kept. Identity and security notices are always
              emailed.
            </p>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            {saved ? (
              <p role="status" className="text-sm text-[#0f7a1c]">
                Preferences saved.
              </p>
            ) : null}
            <div className="flex justify-end">
              <Button
                type="button"
                className="h-11"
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
        ) : (
          (() => {
            const channel = UNSUPPORTED_CHANNELS[tab];
            const Icon = channel.icon;
            return (
              <div className="flex items-start gap-3 rounded-xl border border-dashed border-border bg-surface p-4">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-primary">
                  <Icon className="size-4" aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">{channel.title}</p>
                  <p className="mt-1 text-xs text-[#555653]">{channel.body}</p>
                </div>
              </div>
            );
          })()
        )}
      </div>
    </div>
  );
}
