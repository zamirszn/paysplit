import { requireUser } from "@/server/auth/session";
import { handle } from "@/server/http/handler";
import { parseRouteId } from "@/server/http/params";
import { renderReceiptPdf } from "@/server/documents/receipt";
import { ConflictError } from "@/server/services/errors";
import { getProfileService } from "@/server/services/profile";
import { getTransactionService } from "@/server/services/transactions";

type Context = { params: Promise<{ id: string }> };

/** FR-23 receipt. Only supported, successful transactions owned by the user. */
export async function GET(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const id = await parseRouteId(context);
    const transaction = await getTransactionService().get(user.id, id);

    if (!transaction.receiptAvailable) {
      throw new ConflictError(
        "RECEIPT_NOT_AVAILABLE",
        "A receipt is only available for completed salary credits and beneficiary transfers.",
      );
    }

    const profile = await getProfileService().getProfile(user.id);
    const pdf = await renderReceiptPdf({
      reference: transaction.reference,
      type: transaction.type,
      amountMinor: BigInt(transaction.amountMinor),
      currency: transaction.currency,
      occurredAt: new Date(transaction.createdAt),
      source: transaction.source,
      destination: transaction.destination,
      providerReference: transaction.providerReference,
      feeMinor: transaction.feeMinor === null ? null : BigInt(transaction.feeMinor),
      recipientName: `${profile.firstName} ${profile.lastName}`.trim(),
    });

    return new Response(Buffer.from(pdf), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="paysplit-receipt-${transaction.id}.pdf"`,
        "cache-control": "no-store",
      },
    });
  });
}
