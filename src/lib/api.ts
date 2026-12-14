"use client";

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    requestId?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fieldErrors: Record<string, string[]>;

  constructor(
    message: string,
    options: { code?: string; status?: number; fieldErrors?: Record<string, string[]> } = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.code = options.code ?? "UNKNOWN";
    this.status = options.status ?? 0;
    this.fieldErrors = options.fieldErrors ?? {};
  }
}

/** Fetch a JSON API route and unwrap the `{ data }` envelope. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  const response = await fetch(path, {
    ...init,
    headers,
    credentials: "same-origin",
    cache: "no-store",
  });

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    if (!response.ok) {
      throw new ApiError("Something went wrong. Please try again.", {
        status: response.status,
      });
    }
    throw new ApiError("Unexpected response from the server.", { status: response.status });
  }

  const payload = (await response.json()) as { data?: T } & Partial<ApiErrorBody>;
  if (!response.ok) {
    throw new ApiError(payload.error?.message ?? "Something went wrong. Please try again.", {
      code: payload.error?.code,
      status: response.status,
      fieldErrors: payload.error?.fieldErrors,
    });
  }
  return payload.data as T;
}

export function firstFieldError(error: unknown, field: string): string | undefined {
  if (error instanceof ApiError) return error.fieldErrors[field]?.[0];
  return undefined;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}
