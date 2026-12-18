import { toNextJsHandler } from "better-auth/next-js";

import { getAuth } from "@/server/auth";
import { isDirectSignUpRequest } from "@/server/auth/direct-signup";

const handler = toNextJsHandler((request: Request) => getAuth().handler(request));

async function guardedPost(request: Request): Promise<Response> {
  const pathname = new URL(request.url).pathname;
  if (isDirectSignUpRequest(request.method, pathname)) {
    return Response.json(
      {
        error: {
          code: "DIRECT_SIGN_UP_DISABLED",
          message: "Use /api/auth/register to create an account.",
        },
      },
      { status: 403, headers: { "cache-control": "no-store" } },
    );
  }
  return handler.POST(request);
}

export const GET = handler.GET;
export const POST = guardedPost;
export const PATCH = handler.PATCH;
export const PUT = handler.PUT;
export const DELETE = handler.DELETE;
