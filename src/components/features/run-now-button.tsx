"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Play } from "lucide-react";

import { apiFetch, errorMessage } from "@/lib/api";
import { Button } from "@/components/ui/button";

export function RunNowButton({ available }: { available: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!available) return null;

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setError(null);
          try {
            await apiFetch("/api/splits/run-now", { method: "POST" });
            router.refresh();
          } catch (cause) {
            setError(errorMessage(cause));
          } finally {
            setPending(false);
          }
        }}
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Play className="size-4" aria-hidden />
        )}
        Run split now
      </Button>
      {error ? (
        <p role="alert" className="max-w-52 text-right text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
