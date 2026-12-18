import { passwordPolicyError } from "@/core/auth/password-policy";

const PASSWORD_POLICY_PATHS = new Set([
  "/sign-up/email",
  "/reset-password",
  "/change-password",
]);

/**
 * Applied by the Better Auth `hooks.before` middleware so the register
 * wrapper's password policy (10+ chars, letter + number) also covers password
 * resets, password changes and direct sign-up calls.
 */
export function authPasswordPolicyViolation(
  path: string | undefined,
  body: unknown,
): string | null {
  if (!path || !PASSWORD_POLICY_PATHS.has(path)) return null;
  const record =
    typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  const password = path === "/sign-up/email" ? record.password : record.newPassword;
  // Malformed/absent passwords are rejected by the endpoint's own schema.
  if (typeof password !== "string") return null;
  return passwordPolicyError(password);
}
