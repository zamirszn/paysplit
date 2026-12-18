import "server-only";

import { getSessionUser, type SessionUser } from "@/server/auth";
import { ForbiddenError, UnauthorizedError } from "@/server/services/errors";

/** Resolve the session user from cookies. Never accepts a user id from the body. */
export async function requireUser(request: Request): Promise<SessionUser> {
  const user = await getSessionUser(request);
  if (!user) throw new UnauthorizedError();
  return user;
}

/** Admin routes: role is checked here and again in the handler/business service. */
export async function requireAdmin(request: Request): Promise<SessionUser> {
  const user = await requireUser(request);
  if (user.role !== "admin") {
    throw new ForbiddenError("Admin access is required.");
  }
  return user;
}
