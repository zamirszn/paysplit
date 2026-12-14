import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { getAuth, type SessionUser } from "@/server/auth";

/** Resolve the session from Next.js request headers (server components). */
export async function getSessionUserFromHeaders(): Promise<SessionUser | null> {
  const cookieHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: cookieHeaders });
  return (session?.user as SessionUser | undefined) ?? null;
}

/** App layout guard: unauthenticated users go to login with a return path. */
export async function requirePageUser(returnTo?: string): Promise<SessionUser> {
  const user = await getSessionUserFromHeaders();
  if (!user) {
    redirect(returnTo ? `/login?next=${encodeURIComponent(returnTo)}` : "/login");
  }
  return user;
}
