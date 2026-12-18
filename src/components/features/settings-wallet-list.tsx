import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { naira } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { WalletView } from "@/server/services/wallets";
import { categoryStyle } from "@/components/app/category";
import { knownCategory, TransactionCategoryIcon } from "./transaction-category";

/** Compact coloured wallet rows for the Profile & Settings sidebar. */
export function SettingsWalletList({ wallets }: { wallets: WalletView[] }) {
  if (wallets.length === 0) {
    return <p className="mt-2 text-sm text-[#555653]">No wallets yet.</p>;
  }

  return (
    <ul className="mt-3 space-y-2">
      {wallets.map((wallet) => {
        const style = categoryStyle(wallet.category);
        return (
          <li key={wallet.id}>
            <Link
              href={`/destinations/wallets/${wallet.id}`}
              className={cn(
                "flex min-h-14 items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                style.bg,
              )}
            >
              <span className="flex min-w-0 items-center gap-3">
                <TransactionCategoryIcon
                  category={knownCategory(wallet.category)}
                  variant="tile"
                  size="sm"
                />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-foreground">
                    {wallet.name}
                  </span>
                  <span className="block text-xs text-[#414141]">{style.label}</span>
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                <span className="text-sm font-semibold text-foreground">
                  {naira(wallet.balanceMinor)}
                </span>
                <ChevronRight className="size-4 text-[#414141]" aria-hidden />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
