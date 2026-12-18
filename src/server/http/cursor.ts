import { ValidationError } from "@/server/services/errors";
import { uuidSchema } from "@/server/http/params";

interface CursorPayload {
  /** Full-precision PostgreSQL timestamp text (`to_char(..., '...US...')`). */
  createdAt: string;
  id: string;
}

const TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;

/**
 * Opaque keyset cursor for `(created_at DESC, id DESC)` pagination.
 *
 * Accepts the exact database timestamp text so microsecond precision survives
 * the round trip. JS `Date` only stores milliseconds; using it here would skip
 * rows that share a transaction timestamp (a very common case, because one
 * business operation posts several ledger transactions under `now()`).
 */
export function encodeCursor(createdAt: Date | string, id: string): string {
  const createdAtText =
    createdAt instanceof Date ? createdAt.toISOString() : createdAt;
  if (!TIMESTAMP_RE.test(createdAtText)) {
    throw new Error("cursor timestamp must be full-precision ISO-8601 UTC");
  }
  const payload: CursorPayload = { createdAt: createdAtText, id };
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export function decodeCursor(cursor: string): { createdAt: string; id: string } {
  try {
    const raw = Buffer.from(cursor, "base64url").toString("utf8");
    const parsed = JSON.parse(raw) as Partial<CursorPayload>;
    if (typeof parsed.createdAt !== "string" || typeof parsed.id !== "string") {
      throw new Error("shape");
    }
    if (!TIMESTAMP_RE.test(parsed.createdAt)) throw new Error("timestamp");
    if (Number.isNaN(new Date(parsed.createdAt).getTime())) throw new Error("date");
    if (!uuidSchema.safeParse(parsed.id).success) throw new Error("id");
    return { createdAt: parsed.createdAt, id: parsed.id };
  } catch {
    throw new ValidationError("Invalid pagination cursor.");
  }
}
