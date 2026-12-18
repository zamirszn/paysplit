export const instant = false;

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { requirePageUser } from "@/server/auth/page-session";
import { WalletForm } from "@/components/features/wallet-form";

export default async function NewWalletPage() {
  await requirePageUser("/destinations/wallets/new");

  return (
    <div className="mx-auto w-full max-w-[678px]">
      <nav aria-label="Breadcrumb" className="mb-4">
        <Link
          href="/destinations"
          className="inline-flex min-h-11 items-center gap-1 text-sm text-[#555653] transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <ArrowLeft className="size-4" aria-hidden /> Back to destinations
        </Link>
      </nav>
      <WalletForm />
    </div>
  );
}
