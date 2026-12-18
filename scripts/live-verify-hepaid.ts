/**
 * Live verification for the HePaid adapter against the real test API.
 *
 * Read-only by default. Never prints credentials. Transfer mode moves sandbox
 * money and is opt-in.
 *
 * Usage (from the repo root, with HEPAID_SECRET_KEY in .env.local):
 *   pnpm exec tsx --conditions=react-server scripts/live-verify-hepaid.ts
 *   pnpm exec tsx --conditions=react-server scripts/live-verify-hepaid.ts --va <reference>
 *   pnpm exec tsx --conditions=react-server scripts/live-verify-hepaid.ts --resolve <bankCode> <accountNumber>
 *   pnpm exec tsx --conditions=react-server scripts/live-verify-hepaid.ts --transfer <bankCode> <accountNumber> <amountMinor> <reference>
 */
import { config } from "dotenv";

config({ path: ".env.local" });
config();

import { createHePaidAdapter } from "../src/server/adapters/hepaid";

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set (add it to .env.local).`);
  return value;
}

function assertInteger(value: string, flag: string): bigint {
  if (!/^\d+$/.test(value)) throw new Error(`${flag} expects an integer minor-unit amount.`);
  return BigInt(value);
}

async function main(): Promise<void> {
  const provider = createHePaidAdapter({
    baseUrl: required("HEPAID_BASE_URL"),
    secretKey: required("HEPAID_SECRET_KEY"),
  });

  const args = process.argv.slice(2);
  const flag = args[0];

  const banks = await provider.listBanks();
  console.log(`banks: ${banks.length} (first: ${banks[0]?.code} ${banks[0]?.name})`);

  if (flag === "--resolve") {
    const [, bankCode, accountNumber] = args;
    if (!bankCode || !accountNumber) throw new Error("--resolve needs <bankCode> <accountNumber>");
    const resolved = await provider.resolveBankAccount({ bankCode, accountNumber });
    console.log("resolve:", JSON.stringify(resolved));
    return;
  }

  if (flag === "--transfer") {
    const [, bankCode, accountNumber, amountMinor, reference] = args;
    if (!bankCode || !accountNumber || !amountMinor || !reference) {
      throw new Error("--transfer needs <bankCode> <accountNumber> <amountMinor> <reference>");
    }
    const resolved = await provider.resolveBankAccount({ bankCode, accountNumber });
    const transfer = await provider.transfer(
      {
        reference,
        amountMinor: assertInteger(amountMinor, "--transfer"),
        currency: "NGN",
        recipient: resolved,
        narration: "PaySplit live verification",
        metadata: { purpose: "paysplit-live-verification" },
      },
      `paysplit-live-${reference}`,
    );
    console.log("transfer:", JSON.stringify(transfer));
    const fetched = await provider.getTransfer(reference);
    console.log("transfer (fetched):", JSON.stringify(fetched));
    return;
  }

  const reference =
    flag === "--va" ? args[1] : process.env.HEPAID_VERIFY_VA_REFERENCE ?? "paysplit_livecheck_20261216";
  if (!reference) throw new Error("--va needs <reference>");
  const account = await provider.getVirtualAccount(reference);
  console.log("virtualAccount:", JSON.stringify(account));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "unknown error";
  console.error(`live verification failed: ${message}`);
  process.exitCode = 1;
});
