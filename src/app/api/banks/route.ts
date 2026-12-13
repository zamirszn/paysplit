import { requireUser } from "@/server/auth/session";
import { handle } from "@/server/http/handler";
import { getBankService } from "@/server/services/banks";

/** Supported banks from the payment provider (cached for a day per instance). */
export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    await requireUser(request);
    return { banks: await getBankService().list() };
  });
}
