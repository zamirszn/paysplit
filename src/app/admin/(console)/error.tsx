"use client";

import { useEffect } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function AdminConsoleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Server logs carry the full detail and request id; never surface internals.
    console.error("Admin page error", error.digest ?? error.name);
  }, [error]);

  return (
    <div
      role="alert"
      className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center text-center"
    >
      <h1 className="text-[22px] font-semibold tracking-[-0.02em]">
        Could not load this admin page
      </h1>
      <p className="mt-2 text-sm text-[#555653]">
        The admin console hit an error. No money records were changed. Try again, or return to the
        overview.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button onClick={reset} className="h-11 rounded-lg px-4">
          Try again
        </Button>
        <Button asChild variant="outline" className="h-11 rounded-lg px-4">
          <Link href="/admin">Back to overview</Link>
        </Button>
      </div>
      {error.digest ? (
        <p className="mt-4 text-xs text-[#555653]">Reference: {error.digest}</p>
      ) : null}
    </div>
  );
}
