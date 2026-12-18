export interface SignupProfileInput {
  name?: unknown;
  firstName?: unknown;
  lastName?: unknown;
}

export interface SignupProfileNames {
  firstName: string;
  lastName: string;
}

function cleanName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 50) return null;
  return trimmed;
}

/**
 * Derives firstName/lastName for a newly created user.
 *
 * The registration wrapper validates names before calling Better Auth, but the
 * additional fields are `input: false` (so `/api/auth/update-user` cannot set
 * them). The create hook reads the validated names from the sign-up request
 * body and falls back to splitting the display name for server-side sign-ups.
 */
export function resolveSignupNames(input: SignupProfileInput): SignupProfileNames {
  const firstName = cleanName(input.firstName);
  const lastName = cleanName(input.lastName);
  if (firstName && lastName) return { firstName, lastName };

  const name = typeof input.name === "string" ? input.name.trim() : "";
  const parts = name.split(/\s+/).filter(Boolean);
  const firstFallback = (parts.shift() ?? "User").slice(0, 50);
  const lastFallback = (parts.join(" ") || "User").slice(0, 50);
  return {
    firstName: firstName ?? firstFallback,
    lastName: lastName ?? lastFallback,
  };
}
