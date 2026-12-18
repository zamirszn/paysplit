import Link from "next/link";
import { ArrowRight } from "lucide-react";

import type { WalletView } from "@/server/services/wallets";
import { bpsToPercentNumber, dateLabel, naira } from "@/lib/format";
import { categoryVisual, WalletTargetProgress } from "./destination-visuals";

export function DestinationWalletCard({ wallet }: { wallet: WalletView }) {
  const visual = categoryVisual(wallet.category);
  const Icon = visual.icon;
  const progress = bpsToPercentNumber(wallet.targetProgressBps);

  return (
    <article
      className={`flex h-full flex-col rounded-2xl p-6 ${visual.cardBg}`}
      aria-labelledby={`destination-wallet-${wallet.id}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <span
            className={`grid size-[52px] shrink-0 place-items-center rounded-xl text-white ${visual.tileBg}`}
            aria-hidden
          >
            <Icon className="size-6" />
          </span>
          <div className="min-w-0">
            <h3
              id={`destination-wallet-${wallet.id}`}
              className="truncate text-[17px] font-semibold leading-tight text-foreground"
            >
              {wallet.name}
            </h3>
            <p className="mt-0.5 text-xs text-[#555653]">{visual.label}</p>
          </div>
        </div>
        <p className="shrink-0 text-xl font-semibold tracking-[-0.02em] tabular-nums sm:text-[22px]">
          {naira(wallet.balanceMinor)}
        </p>
      </div>

      <div className="mt-7 mb-6">
        <WalletTargetProgress value={progress} targetMinor={wallet.targetMinor} />
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-black/10 pt-3 text-[13px]">
        <span className="text-[#555653]">Created: {dateLabel(wallet.createdAt)}</span>
        <Link
          href={`/destinations/wallets/${wallet.id}`}
          className="-my-2 inline-flex min-h-11 items-center gap-1 rounded-md px-1 font-medium text-foreground transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          View wallet <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </article>
  );
}
