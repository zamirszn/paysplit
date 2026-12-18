"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // The server logs the full error with a request id; never surface internals.
    console.error("Page error", error.digest ?? error.name);
  }, [error]);

  return (
    <div
      role="alert"
      className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center text-center"
    >
      <span
        aria-hidden
        className="grid size-12 place-items-center rounded-full bg-[#fdecea] text-[#a83423]"
      >
        <TriangleAlert className="size-6" />
      </span>
      <h1 className="mt-4 text-2xl font-semibold tracking-[-0.02em]">
        Something went wrong
      </h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        We could not load this page. Your money and ledger records are safe. Try again, or
        return to the dashboard.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button type="button" className="min-h-11" onClick={reset}>
          <RotateCcw className="size-4" aria-hidden />
          Try again
        </Button>
        <Button asChild variant="outline" className="min-h-11">
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
      </div>
      {error.digest ? (
        <p className="mt-4 text-xs text-muted-foreground">Reference: {error.digest}</p>
      ) : null}
    </div>
  );
}
