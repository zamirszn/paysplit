import "server-only";

import { isActiveUserStatus } from "@/core/auth/status";
import { createAuth, type Auth } from "@/server/auth/config";

let instance: Auth | undefined;

/** Lazy singleton so importing this module never reads env at build time. */
export function getAuth(): Auth {
  instance ??= createAuth();
  return instance;
}

/** Test-only replacement. Fakes are wired only by automated tests. */
export function setAuthForTests(auth: Auth | undefined): void {
  instance = auth;
}

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  role: string;
  firstName: string;
  lastName: string;
  country: string | null;
  phone: string | null;
  timezone: string;
  status: string;
};

export async function getSessionUser(request: Request): Promise<SessionUser | null> {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return null;
  const user = session.user as SessionUser;
  // Suspended/closed accounts are denied at the session boundary, not only in UI.
  if (!isActiveUserStatus(user.status)) return null;
  return user;
}
