import type { ZodType } from "zod";

import { env } from "@/server/config/env";
import { getLogger } from "@/server/logging/logger";
import { AppError, ForbiddenError, ValidationError } from "@/server/services/errors";

interface ErrorEnvelope {
  error: {
    code: string;
    message: string;
    requestId: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const candidate = forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  return candidate.slice(0, 64);
}

export function requestUserAgent(request: Request): string | undefined {
  return request.headers.get("user-agent")?.slice(0, 512) ?? undefined;
}

/** Rejects cross-origin cookie-auth mutations when the browser sends an Origin. */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) return;

  const allowed = new Set<string>();
  try {
    allowed.add(new URL(env().APP_URL).origin);
  } catch {
    /* validated by env() elsewhere */
  }
  try {
    allowed.add(new URL(request.url).origin);
  } catch {
    /* ignore */
  }

  if (!allowed.has(origin)) {
    throw new ForbiddenError("Cross-origin request rejected.");
  }
}

export function parseJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  return (async () => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ValidationError("Request body must be valid JSON.");
    }

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.length > 0 ? issue.path.join(".") : "_";
        (fieldErrors[key] ??= []).push(issue.message);
      }
      throw new ValidationError("Check the highlighted fields.", fieldErrors);
    }
    return parsed.data;
  })();
}

function toErrorEnvelope(error: AppError, requestId: string): ErrorEnvelope {
  return {
    error: {
      code: error.code,
      message: error.message,
      requestId,
      ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
    },
  };
}

/**
 * Uniform JSON handler: data envelope on success, error envelope + requestId
 * on failure, no stack traces or secrets in responses. Cache-Control is always
 * no-store for authenticated data.
 */
export async function handle(
  request: Request,
  fn: () => Promise<unknown | Response>,
): Promise<Response> {
  const requestId = crypto.randomUUID();

  try {
    const result = await fn();
    const response =
      result instanceof Response
        ? result
        : Response.json({ data: result }, { status: 200 });

    response.headers.set("x-request-id", requestId);
    response.headers.set("cache-control", "no-store");
    return response;
  } catch (error) {
    if (error instanceof AppError) {
      const headers = new Headers({
        "content-type": "application/json",
        "cache-control": "no-store",
        "x-request-id": requestId,
      });
      if (error.retryAfterSeconds) {
        headers.set("retry-after", String(error.retryAfterSeconds));
      }
      return new Response(JSON.stringify(toErrorEnvelope(error, requestId)), {
        status: error.status,
        headers,
      });
    }

    getLogger().error(
      { requestId, errorName: error instanceof Error ? error.name : "UnknownError" },
      "unhandled request error",
    );
    return new Response(
      JSON.stringify({
        error: {
          code: "INTERNAL_ERROR",
          message: "Something went wrong. Please try again.",
          requestId,
        },
      } satisfies ErrorEnvelope),
      {
        status: 500,
        headers: { "content-type": "application/json", "cache-control": "no-store", "x-request-id": requestId },
      },
    );
  }
}
