"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Pause, Play, SquarePen, Trash2 } from "lucide-react";

import { ApiError, apiFetch, errorMessage } from "@/lib/api";
import type { SplitRuleView } from "@/server/services/rules";
import { Button } from "@/components/ui/button";

interface ActionError {
  message: string;
  href?: string;
  linkLabel?: string;
}

export function RuleActions({
  rule,
  showEdit = true,
}: {
  rule: SplitRuleView;
  showEdit?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<ActionError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function run(action: "activate" | "pause" | "resume" | "delete") {
    if (
      action === "delete" &&
      !window.confirm(`Delete the rule “${rule.name}”? Past executions are kept.`)
    ) {
      return;
    }
    setPending(action);
    setError(null);
    setNotice(null);
    try {
      if (action === "delete") {
        await apiFetch(`/api/rules/${rule.id}`, { method: "DELETE" });
      } else {
        await apiFetch(`/api/rules/${rule.id}/${action}`, { method: "POST" });
      }
      const messages: Record<typeof action, string> = {
        activate: "Rule activated.",
        pause: "Rule paused.",
        resume: "Rule resumed.",
        delete: "Rule deleted.",
      };
      setNotice(messages[action]);
      router.refresh();
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === "KYC_REQUIRED") {
        setError({
          message: "Verify your identity before activating rules.",
          href: "/onboarding",
          linkLabel: "Verify identity",
        });
      } else if (cause instanceof ApiError && cause.code === "EMAIL_VERIFICATION_REQUIRED") {
        setError({
          message: "Verify your email before activating rules.",
          href: "/verify-email",
          linkLabel: "Verify email",
        });
      } else {
        setError({ message: errorMessage(cause) });
      }
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center justify-end gap-0.5">
        {rule.status === "active" ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 rounded-lg text-[#555653] hover:text-foreground"
            aria-label={`Pause ${rule.name}`}
            title="Pause rule"
            disabled={pending !== null}
            onClick={() => run("pause")}
          >
            {pending === "pause" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Pause className="size-4" aria-hidden />
            )}
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 rounded-lg text-[#555653] hover:text-foreground"
            aria-label={`${rule.status === "paused" ? "Resume" : "Activate"} ${rule.name}`}
            title={rule.status === "paused" ? "Resume rule" : "Activate rule"}
            disabled={pending !== null}
            onClick={() => run(rule.status === "paused" ? "resume" : "activate")}
          >
            {pending === "activate" || pending === "resume" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Play className="size-4" aria-hidden />
            )}
          </Button>
        )}

        {showEdit ? (
          <Button
            variant="ghost"
            size="icon"
            asChild
            className="size-11 rounded-lg text-[#555653] hover:text-foreground"
          >
            <Link href={`/rules/${rule.id}/edit`} aria-label={`Edit ${rule.name}`} title="Edit rule">
              <SquarePen className="size-4" aria-hidden />
            </Link>
          </Button>
        ) : null}

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 rounded-lg text-destructive hover:bg-[#fdecea] hover:text-destructive"
          aria-label={`Delete ${rule.name}`}
          title="Delete rule"
          disabled={pending !== null}
          onClick={() => run("delete")}
        >
          {pending === "delete" ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Trash2 className="size-4" aria-hidden />
          )}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="max-w-56 text-right text-xs font-medium text-destructive">
          {error.message}
          {error.href && error.linkLabel ? (
            <>
              {" "}
              <Link href={error.href} className="underline underline-offset-2">
                {error.linkLabel}
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-xs font-medium text-[#0f7a1c]">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
