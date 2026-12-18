import "server-only";

import pino, { type Logger } from "pino";

import { env } from "@/server/config/env";

let logger: Logger | undefined;

/**
 * Structured logger with defence-in-depth redaction. Callers must still avoid
 * passing PII; this list is a backstop, not permission to log identifiers.
 */
export function getLogger(): Logger {
  if (!logger) {
    logger = pino({
      level: env().LOG_LEVEL,
      redact: {
        paths: [
          "req.headers.authorization",
          "req.headers.cookie",
          "*.password",
          "*.token",
          "*.secret",
          "*.apiKey",
          "*.authorization",
          "*.bvn",
          "*.nin",
          "*.idNumber",
          "*.selfie",
          "*.selfieBase64",
          "*.accountNumber",
        ],
        censor: "[redacted]",
      },
    });
  }
  return logger;
}
