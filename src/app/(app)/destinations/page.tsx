export const instant = false;

import Link from "next/link";
import { ArrowRight, Plus, Users, Wallet } from "lucide-react";

import { getPaymentProvider } from "@/server/adapters/hepaid/provider";
import { requirePageUser } from "@/server/auth/page-session";
import { getBeneficiaryService, type BeneficiaryView } from "@/server/services/beneficiaries";
import { getTransactionService } from "@/server/services/transactions";
import { getWalletService } from "@/server/services/wallets";
import { dateLabel, dateTimeLabel, signedNaira } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { EmptyState } from "@/components/app/empty-state";
import { WalletCard } from "@/components/app/wallet-card";
import { CategoryChip } from "@/components/app/category";
import { BeneficiaryForm, type BankOption } from "@/components/features/beneficiary-form";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";


function param(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function loadBanks(): Promise<BankOption[]> {
  try {
    const provider = getPaymentProvider();
    const banks = await provider.listBanks();
    return banks.map((bank) => ({ code: bank.code, name: bank.name }));
  } catch {
    return [];
  }
}

export default async function DestinationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePageUser("/destinations");
  const params = await searchParams;
  const tab = param(params.tab) === "beneficiaries" ? "beneficiaries" : "wallets";

  const wallets = await getWalletService().list(user.id);
  const [beneficiaries, banks, activity] = await Promise.all([
    tab === "beneficiaries" ? getBeneficiaryService().list(user.id) : Promise.resolve<BeneficiaryView[]>([]),
    tab === "beneficiaries" ? loadBanks() : Promise.resolve<BankOption[]>([]),
    getTransactionService().list(user.id, { limit: 10 }),
  ]);

  return (
    <div>
      <PageHeader
        title="Destinations"
        description="Wallets and beneficiaries are where your salary gets split."
        action={
          tab === "wallets" ? (
            <Button asChild>
              <Link href="/destinations/wallets/new">
                <Plus className="size-4" aria-hidden /> Create wallet
              </Link>
            </Button>
          ) : null
        }
      />

      <div className="mb-5 inline-flex rounded-lg border border-border bg-white p-1" role="tablist" aria-label="Destination type">
        <Link
          href="/destinations?tab=wallets"
          role="tab"
          aria-selected={tab === "wallets"}
          className={`rounded-md px-4 py-1.5 text-sm font-medium ${
            tab === "wallets" ? "bg-secondary text-foreground" : "text-[#5f5f5f] hover:text-foreground"
          }`}
        >
          Wallets
        </Link>
        <Link
          href="/destinations?tab=beneficiaries"
          role="tab"
          aria-selected={tab === "beneficiaries"}
          className={`rounded-md px-4 py-1.5 text-sm font-medium ${
            tab === "beneficiaries" ? "bg-secondary text-foreground" : "text-[#5f5f5f] hover:text-foreground"
          }`}
        >
          Beneficiary
        </Link>
      </div>

      {tab === "wallets" ? (
        <>
          {wallets.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="Create your first wallet"
              description="Wallets hold portions of your salary for savings, rent, bills or any goal."
              action={
                <Button asChild>
                  <Link href="/destinations/wallets/new">
                    <Plus className="size-4" aria-hidden /> Create wallet
                  </Link>
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {wallets.map((wallet) => (
                <WalletCard key={wallet.id} wallet={wallet} />
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <section className="rounded-2xl border border-border bg-white">
            <div className="border-b border-border px-5 py-4">
              <h2 className="text-sm font-medium">Your beneficiaries</h2>
              <p className="text-xs text-muted-foreground">
                Account numbers are verified with the bank and only shown masked.
              </p>
            </div>
            {beneficiaries.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={Users}
                  title="No beneficiaries yet"
                  description="Add someone you send money to on payday. We verify their account before saving."
                />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Bank</TableHead>
                    <TableHead>Account</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Added</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {beneficiaries.map((beneficiary) => (
                    <TableRow key={beneficiary.id}>
                      <TableCell className="font-medium">{beneficiary.name}</TableCell>
                      <TableCell className="text-muted-foreground">{beneficiary.bankName}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {beneficiary.accountNumberMasked} · {beneficiary.accountName}
                      </TableCell>
                      <TableCell><CategoryChip category={beneficiary.category} /></TableCell>
                      <TableCell className="text-muted-foreground">{dateLabel(beneficiary.createdAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-white p-5">
            <h2 className="text-sm font-medium">Add a beneficiary</h2>
            <p className="mb-4 text-xs text-muted-foreground">
              We run a name enquiry before saving. Nothing is paid at this step.
            </p>
            <BeneficiaryForm banks={banks} />
          </section>
        </div>
      )}

      <section className="mt-6 rounded-2xl border border-border bg-white">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-sm font-medium">All wallet activity</h2>
          <Link href="/transactions" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            View ledger <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
        {activity.transactions.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">
            No wallet activity yet. Your salary allocations will appear here.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reference</TableHead>
                <TableHead>Destination</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activity.transactions.map((transaction) => (
                <TableRow key={transaction.id}>
                  <TableCell className="text-xs text-muted-foreground">
                    <span title={transaction.reference}>{transaction.reference.slice(0, 18)}</span>
                  </TableCell>
                  <TableCell>
                    <Link href={`/transactions/${transaction.id}`} className="font-medium hover:underline">
                      {transaction.destination.label}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{transaction.description}</TableCell>
                  <TableCell className="text-muted-foreground">{dateTimeLabel(transaction.createdAt)}</TableCell>
                  <TableCell><StatusPill status={transaction.status} /></TableCell>
                  <TableCell
                    className={`text-right font-medium ${
                      transaction.direction === "IN"
                        ? "text-[#0f7a1c]"
                        : transaction.direction === "OUT"
                          ? "text-destructive"
                          : "text-primary"
                    }`}
                  >
                    {signedNaira(transaction.amountMinor, transaction.direction)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
