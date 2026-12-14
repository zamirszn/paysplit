export const instant = false;

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { requirePageUser } from "@/server/auth/page-session";
import { PageHeader } from "@/components/app/page-header";
import { WalletForm } from "@/components/features/wallet-form";


export default async function NewWalletPage() {
  await requirePageUser("/destinations/wallets/new");

  return (
    <div className="mx-auto max-w-xl">
      <Link href="/destinations" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Back to destinations
      </Link>
      <PageHeader
        title="Create wallet"
        description="Give this slice of your salary a name and, optionally, a savings target."
      />
      <section className="rounded-2xl border border-border bg-white p-6">
        <WalletForm />
      </section>
    </div>
  );
}
