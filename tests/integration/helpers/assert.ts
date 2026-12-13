import { expect } from "vitest";

/** Drizzle wraps driver errors; match anywhere in the cause chain. */
export function errorChain(error: unknown): string {
  const messages: string[] = [];
  let current: unknown = error;
  for (let depth = 0; current && depth < 6; depth += 1) {
    if (current instanceof Error) messages.push(current.message);
    current = (current as { cause?: unknown }).cause;
  }
  return messages.join(" | ");
}

export async function rejectsWith(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
  let caught: unknown;
  try {
    await promise;
  } catch (error) {
    caught = error;
  }
  expect(caught, `expected rejection matching ${pattern}`).toBeDefined();
  expect(errorChain(caught)).toMatch(pattern);
}
