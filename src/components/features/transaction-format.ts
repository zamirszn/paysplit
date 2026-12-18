import type { TransactionView } from "@/server/services/transactions";
import { naira, signedNaira } from "@/lib/format";

export interface TransactionAmountDisplay {
  text: string;
  className: string;
}

/**
 * Display-only signed amount. Direction and sign come from the ledger-derived
 * transaction view; values render from integer minor units via src/lib/format.
 */
export function transactionAmountDisplay(
  transaction: Pick<TransactionView, "amountMinor" | "currency" | "direction" | "type">,
): TransactionAmountDisplay {
  if (transaction.direction === "IN") {
    return {
      text: signedNaira(transaction.amountMinor, "IN"),
      className: "text-[#0f7a1c]",
    };
  }
  if (transaction.direction === "OUT") {
    return {
      text: signedNaira(transaction.amountMinor, "OUT"),
      className: "text-destructive",
    };
  }
  // Internal salary ↔ wallet movements: allocation leaves the salary account
  // (blue, negative); moving funds back to salary is positive.
  const incoming = transaction.type === "WALLET_TO_SALARY";
  return {
    text: `${incoming ? "+" : "-"}${naira(transaction.amountMinor, transaction.currency)}`,
    className: "text-primary",
  };
}
