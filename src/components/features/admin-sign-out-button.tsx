"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";

export function AdminSignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    try {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
        credentials: "same-origin",
      });
    } catch {
      // The login page re-checks the session server-side, so navigating there
      // is safe even if the sign-out request failed in transit.
    }
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      onClick={signOut}
      className="h-12 w-full rounded-lg border-primary text-[15px] font-medium text-primary hover:bg-accent hover:text-accent-foreground"
    >
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {pending ? "Signing out…" : "Sign Out"}
    </Button>
  );
}
