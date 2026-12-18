import Link from "next/link";
import { ReceiptText } from "lucide-react";

import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";

export default function TransactionNotFound() {
  return (
    <div className="mx-auto max-w-3xl py-8">
      <EmptyState
        icon={ReceiptText}
        title="Transaction not found"
        description="We couldn't find that transaction in your account. It may belong to another account or no longer exist."
        action={
          <Button asChild className="h-11">
            <Link href="/transactions">Back to transactions</Link>
          </Button>
        }
      />
    </div>
  );
}
