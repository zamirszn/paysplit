import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { Logo } from "@/components/app/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#fbfbfb] px-6 text-center">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[360px] bg-[radial-gradient(60%_80%_at_50%_0%,#d6edfd_0%,rgba(251,251,251,0)_72%)]"
      />
      <Logo />
      <p className="mt-6 text-sm font-medium text-primary">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-[-0.02em]">
        We couldn&apos;t find that page
      </h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        The page may have moved, or the record may belong to another account.
      </p>
      <Button asChild className="mt-6 min-h-11">
        <Link href="/dashboard">
          <ArrowLeft className="size-4" aria-hidden />
          Back to dashboard
        </Link>
      </Button>
    </div>
  );
}
