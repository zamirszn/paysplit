import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handle } from "@/server/http/handler";
import { getSalaryAccountService } from "@/server/services/salary-accounts";

/** Salary account details + derived balance (0 until the first credit). */
export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    return getSalaryAccountService().getSalaryAccount(user.id);
  });
}

/** Reserve the user's dedicated virtual account. KYC-gated and idempotent. */
export async function POST(request: Request): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    return getSalaryAccountService().provision(user.id);
  });
}
