import Link from "next/link";
import { ArrowRight } from "lucide-react";

import type { WalletView } from "@/server/services/wallets";
import { dateLabel, naira, bpsToPercentNumber } from "@/lib/format";
import { CategoryChip, categoryStyle } from "./category";
import { ProgressBar } from "./progress-bar";

export function WalletCard({ wallet }: { wallet: WalletView }) {
  const style = categoryStyle(wallet.category);
  const progress = bpsToPercentNumber(wallet.targetProgressBps);

  return (
    <article
      className={`flex flex-col rounded-2xl border border-transparent p-5 ${style.bg}`}
      aria-labelledby={`wallet-${wallet.id}-name`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`grid size-11 place-items-center rounded-lg bg-white/80 text-sm font-semibold ${style.fg}`}
            aria-hidden
          >
            {style.label.slice(0, 1)}
          </span>
          <div>
            <h3 id={`wallet-${wallet.id}-name`} className="text-[15px] font-semibold">
              {wallet.name}
            </h3>
            <p className="text-xs text-[#555653]">{style.label}</p>
          </div>
        </div>
        <p className="text-xl font-semibold tracking-[-0.02em]">{naira(wallet.balanceMinor)}</p>
      </div>

      <div className="mt-5">
        {wallet.targetMinor ? (
          <ProgressBar
            value={progress}
            label={`Target: ${naira(wallet.targetMinor)}`}
            className="[&_span:last-child]:text-[#414141]"
          />
        ) : (
          <p className="text-xs text-[#555653]">No savings target set</p>
        )}
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-black/10 pt-3 text-xs">
        <span className="text-[#555653]">Created: {dateLabel(wallet.createdAt)}</span>
        <Link
          href={`/destinations/wallets/${wallet.id}`}
          className="inline-flex items-center gap-1 font-medium text-foreground hover:underline"
        >
          View wallet <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </article>
  );
}

export function WalletMiniRow({ wallet }: { wallet: WalletView }) {
  const style = categoryStyle(wallet.category);
  return (
    <Link
      href={`/destinations/wallets/${wallet.id}`}
      className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 ${style.bg} transition-opacity hover:opacity-90`}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          className={`grid size-9 shrink-0 place-items-center rounded-lg bg-white/80 text-xs font-semibold ${style.fg}`}
          aria-hidden
        >
          {style.label.slice(0, 1)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{wallet.name}</span>
          <span className="block text-xs text-[#555653]">{style.label}</span>
        </span>
      </span>
      <span className="shrink-0 text-sm font-semibold">{naira(wallet.balanceMinor)}</span>
    </Link>
  );
}

export function WalletChip({ category }: { category: string }) {
  return <CategoryChip category={category} />;
}
