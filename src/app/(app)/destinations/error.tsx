"use client";

import { useEffect } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function DestinationsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Destinations page error", error.digest ?? error.name);
  }, [error]);

  return (
    <div
      role="alert"
      className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center text-center"
    >
      <h1 className="text-xl font-semibold">Couldn&apos;t load destinations</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        We couldn&apos;t load your wallets and beneficiaries. Your money and ledger records are
        safe. Try again, or return to the dashboard.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button onClick={reset} className="h-11 rounded-lg">
          Try again
        </Button>
        <Button asChild variant="outline" className="h-11 rounded-lg">
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
      </div>
      {error.digest ? (
        <p className="mt-4 text-xs text-muted-foreground">Reference: {error.digest}</p>
      ) : null}
    </div>
  );
}
