"use client";

import { useId, useState } from "react";
import { createAuthClient } from "better-auth/react";
import { CircleAlert, Loader2 } from "lucide-react";

import { errorMessage } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const authClient = createAuthClient();

const FIELD_CLASS = "h-12 rounded-lg border-[#d7d7d7] px-4 text-[15px] sm:h-[56px]";

export function AdminPasswordForm() {
  const ids = { current: useId(), next: useId(), confirm: useId(), error: useId() };
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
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
        if (newPassword !== confirmPassword) {
          setError("New passwords do not match.");
          setPending(false);
          return;
        }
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
          setConfirmPassword("");
          setSaved(true);
        } catch (cause) {
          setError(errorMessage(cause));
        } finally {
          setPending(false);
        }
      }}
    >
      <div>
        <Label htmlFor={ids.current} className="mb-1.5 block text-sm font-medium text-[#323232]">
          Current Password
        </Label>
        <Input
          id={ids.current}
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(event) => {
            setCurrentPassword(event.target.value);
            clearFeedback();
          }}
          placeholder="Enter current password"
          required
          disabled={pending}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? ids.error : undefined}
          className={FIELD_CLASS}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={ids.next} className="mb-1.5 block text-sm font-medium text-[#323232]">
            New Password
          </Label>
          <Input
            id={ids.next}
            type="password"
            autoComplete="new-password"
            minLength={10}
            value={newPassword}
            onChange={(event) => {
              setNewPassword(event.target.value);
              clearFeedback();
            }}
            placeholder="Enter new password"
            required
            disabled={pending}
            aria-invalid={error ? true : undefined}
            className={FIELD_CLASS}
          />
        </div>
        <div>
          <Label htmlFor={ids.confirm} className="mb-1.5 block text-sm font-medium text-[#323232]">
            Confirm New Password
          </Label>
          <Input
            id={ids.confirm}
            type="password"
            autoComplete="new-password"
            minLength={10}
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              clearFeedback();
            }}
            placeholder="Re-enter new password"
            required
            disabled={pending}
            aria-invalid={error ? true : undefined}
            className={FIELD_CLASS}
          />
        </div>
      </div>

      <p className="text-xs text-[#555653]">
        At least 10 characters with a letter and a number. Changing your password signs out your
        other sessions.
      </p>

      {error ? (
        <p
          id={ids.error}
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-[#fdecea] px-3 py-2.5 text-sm text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="rounded-lg bg-[#e9f8ec] px-3 py-2.5 text-sm text-[#0f7a1c]">
          Password changed. Other sessions have been signed out.
        </p>
      ) : null}

      <div>
        <Button
          type="submit"
          variant="outline"
          disabled={pending}
          className="h-11 rounded-lg border-primary px-5 text-primary hover:bg-accent hover:text-accent-foreground"
        >
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {pending ? "Changing…" : "Change password"}
        </Button>
      </div>
    </form>
  );
}
