import "server-only";

import { z } from "zod";

const urlString = z
  .string()
  .min(1)
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }, "must be an absolute http(s) URL");

const base64Key32 = z.string().refine((value) => {
  try {
    return Buffer.from(value, "base64").length === 32;
  } catch {
    return false;
  }
}, "must be a base64-encoded 32-byte key");

const optionalEmail = z
  .string()
  .trim()
  .refine((value) => value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "must be an email or empty")
  .transform((value) => (value === "" ? undefined : value))
  .optional();

/**
 * A credential that is absent until a provider is configured.
 *
 * `.env.example` ships these keys blank, and the documented setup is to copy it
 * verbatim, so an empty string means "not configured" and must behave exactly
 * like an unset variable. Without this, leaving any provider unconfigured made
 * the whole app fail to start.
 */
const optionalCredential = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().min(1).optional(),
);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: urlString.default("http://localhost:3000"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),

  DATABASE_URL: z.string().min(1),

  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: urlString.optional(),

  HMAC_KEY: base64Key32,
  ENCRYPTION_KEY: base64Key32,

  DOJAH_BASE_URL: urlString.default("https://sandbox.dojah.io"),
  DOJAH_APP_ID: optionalCredential,
  DOJAH_SECRET_KEY: optionalCredential,
  DOJAH_WEBHOOK_SECRET: optionalCredential,

  HEPAID_BASE_URL: urlString.default(
    "https://hepaid-be-dev-14573850302.europe-west1.run.app/v1",
  ),
  HEPAID_SECRET_KEY: optionalCredential,
  HEPAID_WEBHOOK_SECRET: optionalCredential,

  SMTP_HOST: z.string().min(1).default("smtp.zeptomail.com"),
  SMTP_PORT: z.coerce.number().int().min(1).max(65_535).default(587),
  SMTP_USER: z.string().min(1).default("emailapikey"),
  SMTP_PASSWORD: optionalCredential,
  SMTP_FROM: z.string().min(1).default("noreply@talentnation.ai"),
  DEV_EMAIL_SINK: optionalEmail,

  CRON_SECRET: optionalCredential,
  ADMIN_EMAIL: optionalCredential,
  ADMIN_INITIAL_PASSWORD: optionalCredential,
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

function parseEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    // Never echo values — only key names and messages.
    const detail = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${detail}`);
  }
  return parsed.data;
}

/** Lazily validated environment. Call at runtime, never at module top level in pure code. */
export function env(): Env {
  cached ??= parseEnv();
  return cached;
}

/** Test-only reset so suites can change process.env between cases. */
export function resetEnvCache(): void {
  cached = undefined;
}

export function requireDojahCredentials(): { appId: string; secretKey: string; baseUrl: string } {
  const config = env();
  if (!config.DOJAH_APP_ID || !config.DOJAH_SECRET_KEY) {
    throw new Error("Dojah credentials are not configured (DOJAH_APP_ID / DOJAH_SECRET_KEY).");
  }
  return {
    appId: config.DOJAH_APP_ID,
    secretKey: config.DOJAH_SECRET_KEY,
    baseUrl: config.DOJAH_BASE_URL,
  };
}

export function requireHePaidCredentials(): {
  baseUrl: string;
  secretKey: string;
} {
  const config = env();
  if (!config.HEPAID_SECRET_KEY) {
    throw new Error("HePaid credentials are not configured (HEPAID_SECRET_KEY).");
  }
  return { baseUrl: config.HEPAID_BASE_URL, secretKey: config.HEPAID_SECRET_KEY };
}

export function requireSmtpCredentials(): {
  host: string;
  port: number;
  user: string;
  password: string;
  from: string;
} {
  const config = env();
  if (!config.SMTP_PASSWORD) {
    throw new Error("SMTP credentials are not configured (SMTP_PASSWORD).");
  }
  return {
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    user: config.SMTP_USER,
    password: config.SMTP_PASSWORD,
    from: config.SMTP_FROM,
  };
}
