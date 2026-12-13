import { toNextJsHandler } from "better-auth/next-js";

import { getAuth } from "@/server/auth";

const handler = toNextJsHandler((request: Request) => getAuth().handler(request));

export const GET = handler.GET;
export const POST = handler.POST;
export const PATCH = handler.PATCH;
export const PUT = handler.PUT;
export const DELETE = handler.DELETE;
