/**
 * The public registration wrapper (`POST /api/auth/register`) adds zod
 * validation, name fields, password policy and its own IP rate limit around
 * Better Auth's `signUpEmail`. Direct HTTP calls to Better Auth's built-in
 * `/api/auth/sign-up/email` endpoint would bypass those checks, so the catch-all
 * route handler rejects them while server-side `auth.api.signUpEmail` (used by
 * the wrapper and tests) keeps working.
 */
export function isDirectSignUpRequest(method: string, pathname: string): boolean {
  return method.toUpperCase() === "POST" && /\/api\/auth\/sign-up\/email\/?$/.test(pathname);
}
