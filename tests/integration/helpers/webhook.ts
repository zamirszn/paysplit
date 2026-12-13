import { createHmac } from "node:crypto";

/** Build a valid `HePaid-Signature` header for a raw webhook body. */
export function signHePaidPayload(
  rawBody: string,
  secret = process.env.HEPAID_WEBHOOK_SECRET ?? "",
  timestamp = Math.floor(Date.now() / 1000),
): string {
  const digest = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  return `t=${timestamp},v1=${digest}`;
}
