"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Pause, Play, Trash2 } from "lucide-react";

import { apiFetch, errorMessage } from "@/lib/api";
import type { SplitRuleView } from "@/server/services/rules";
import { Button } from "@/components/ui/button";

export function RuleActions({ rule }: { rule: SplitRuleView }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(action: "activate" | "pause" | "resume" | "delete") {
    if (action === "delete" && !window.confirm(`Delete the rule “${rule.name}”? Past executions are kept.`)) {
      return;
    }
    setPending(action);
    setError(null);
    try {
      if (action === "delete") {
        await apiFetch(`/api/rules/${rule.id}`, { method: "DELETE" });
      } else {
        await apiFetch(`/api/rules/${rule.id}/${action}`, { method: "POST" });
      }
      router.refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex items-center justify-end gap-1">
      {rule.status === "active" ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Pause ${rule.name}`}
          disabled={pending !== null}
          onClick={() => run("pause")}
        >
          {pending === "pause" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Pause className="size-4" aria-hidden />}
        </Button>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`${rule.status === "paused" ? "Resume" : "Activate"} ${rule.name}`}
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
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Delete ${rule.name}`}
        disabled={pending !== null}
        onClick={() => run("delete")}
        className="text-destructive"
      >
        {pending === "delete" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
      </Button>
      {error ? (
        <span role="alert" className="max-w-40 text-right text-xs text-destructive">{error}</span>
      ) : null}
    </div>
  );
}
