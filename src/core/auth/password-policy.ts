export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;

/**
 * Single source of truth for the credential password policy used by the
 * registration wrapper and the Better Auth hooks (reset/change/sign-up).
 * Returns a user-safe message, or null when the password is acceptable.
 */
export function passwordPolicyError(password: string): string | null {
  if (typeof password !== "string") return "Use at least 10 characters.";
  if (password.length < MIN_PASSWORD_LENGTH) return "Use at least 10 characters.";
  if (password.length > MAX_PASSWORD_LENGTH) return "Use at most 128 characters.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return "Use at least one letter and one number.";
  }
  return null;
}
