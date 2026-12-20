import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { config as loadEnv } from 'dotenv';
import { z } from 'zod';

// Load the repo-root .env first, then a package-local one. Missing files are fine.
for (const candidate of [
  resolve(process.cwd(), '../../.env'),
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../.env'),
]) {
  if (existsSync(candidate)) loadEnv({ path: candidate, quiet: true });
}

const isProduction = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test';

function firstSet(...values: Array<string | undefined>): string | undefined {
  for (const value of values) {
    if (value !== undefined && value.trim() !== '') return value;
  }
  return undefined;
}

// The Vercel project was first provisioned for an earlier codebase that used different
// variable names. Accept those names as fallbacks so the existing deployment boots
// without re-entering secrets; the new names always win when both are present.
const legacyAliases: Record<string, string | undefined> = {
  API_BASE_URL: firstSet(process.env.API_BASE_URL, process.env.APP_URL, process.env.BETTER_AUTH_URL),
  APP_BASE_URL: firstSet(process.env.APP_BASE_URL, process.env.APP_URL, process.env.BETTER_AUTH_URL),
  CORS_ORIGIN: firstSet(process.env.CORS_ORIGIN, process.env.APP_URL, process.env.BETTER_AUTH_URL),
  SESSION_SECRET: firstSet(process.env.SESSION_SECRET, process.env.BETTER_AUTH_SECRET),
  FIELD_ENCRYPTION_KEY: firstSet(process.env.FIELD_ENCRYPTION_KEY, process.env.ENCRYPTION_KEY),
  SMTP_USERNAME: firstSet(process.env.SMTP_USERNAME, process.env.SMTP_USER),
  MAIL_FROM: firstSet(process.env.MAIL_FROM, process.env.SMTP_FROM),
  ADMIN_SEED_EMAIL: firstSet(process.env.ADMIN_SEED_EMAIL, process.env.ADMIN_EMAIL),
  ADMIN_SEED_PASSWORD: firstSet(process.env.ADMIN_SEED_PASSWORD, process.env.ADMIN_INITIAL_PASSWORD),
};
const aliasedEnv: Record<string, string> = {};
for (const [key, value] of Object.entries(legacyAliases)) {
  if (value !== undefined) aliasedEnv[key] = value;
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().default('0.0.0.0'),
  API_BASE_URL: z.string().url().default('http://localhost:4000'),
  APP_BASE_URL: z.string().url().default('http://localhost:3000'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgres://postgres:postgres@localhost:55432/paysplit'),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),

  SESSION_SECRET: z.string().min(32).optional(),
  FIELD_ENCRYPTION_KEY: z.string().min(16).optional(),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(168),

  MAIL_TRANSPORT: z.enum(['console', 'smtp']).default('console'),
  SMTP_HOST: z.string().default('smtp.zeptomail.com'),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_SECURE: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === 'true'),
  SMTP_USERNAME: z.string().default('emailapikey'),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().default('PaySplit <noreply@talentnation.ai>'),

  HEPAID_BASE_URL: z
    .string()
    .url()
    .default('https://hepaid-be-dev-14573850302.europe-west1.run.app/v1'),
  HEPAID_SECRET_KEY: z.string().optional(),
  HEPAID_WEBHOOK_SECRET: z.string().optional(),
  HEPAID_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(20_000),
  HEPAID_WEBHOOK_TOLERANCE_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),

  DOJAH_BASE_URL: z.string().url().default('https://sandbox.dojah.io'),
  DOJAH_APP_ID: z.string().optional(),
  DOJAH_PUBLIC_KEY: z.string().optional(),
  DOJAH_SECRET_KEY: z.string().optional(),
  DOJAH_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(30_000),

  CRON_SECRET: z.string().min(16).optional(),
  ADMIN_SEED_EMAIL: z.string().email().optional(),
  ADMIN_SEED_PASSWORD: z.string().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  WORKER_ENABLED: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === true || v === 'true')),
  WORKER_INTERVAL_MS: z.coerce.number().int().min(1000).max(300_000).default(10_000),
  DEV_MAIL_DIR: z.string().default('.dev-mail'),
  SENTRY_DSN: z.string().optional(),
});

const parsed = envSchema.safeParse({ ...process.env, ...aliasedEnv });
if (!parsed.success) {
  const issues = parsed.error.issues
    .map((i) => `${i.path.join('.')}: ${i.message}`)
    .join('; ');
  throw new Error(`Invalid environment configuration: ${issues}`);
}
const env = parsed.data;

function requireInProduction(name: string, value: string | undefined): void {
  if (isProduction && (!value || value.trim().length === 0)) {
    throw new Error(`Missing required production environment variable: ${name}`);
  }
}

if (isProduction) {
  if (env.CORS_ORIGIN.includes('*')) {
    throw new Error('CORS_ORIGIN must be an explicit allowlist in production (wildcards are refused)');
  }
  if (!aliasedEnv.API_BASE_URL || !aliasedEnv.APP_BASE_URL || !aliasedEnv.CORS_ORIGIN) {
    throw new Error('API_BASE_URL, APP_BASE_URL and CORS_ORIGIN must be set explicitly in production');
  }
}
requireInProduction('SESSION_SECRET', env.SESSION_SECRET);
requireInProduction('FIELD_ENCRYPTION_KEY', env.FIELD_ENCRYPTION_KEY);
requireInProduction('CRON_SECRET', env.CRON_SECRET);
requireInProduction('HEPAID_SECRET_KEY', env.HEPAID_SECRET_KEY);
requireInProduction('HEPAID_WEBHOOK_SECRET', env.HEPAID_WEBHOOK_SECRET);
requireInProduction('DOJAH_APP_ID', env.DOJAH_APP_ID);
requireInProduction('DOJAH_SECRET_KEY', env.DOJAH_SECRET_KEY);
if (env.MAIL_TRANSPORT === 'smtp') requireInProduction('SMTP_PASSWORD', env.SMTP_PASSWORD);

const generatedSecrets: string[] = [];
function devSecret(name: string): string {
  generatedSecrets.push(name);
  return randomBytes(48).toString('base64url');
}

const sessionSecret = env.SESSION_SECRET ?? devSecret('SESSION_SECRET');
const fieldKeyInput = env.FIELD_ENCRYPTION_KEY ?? devSecret('FIELD_ENCRYPTION_KEY');
const cronSecret = env.CRON_SECRET ?? devSecret('CRON_SECRET');

/** Normalise a 32-byte AES key from base64, hex or (development) a passphrase. */
function parseFieldKey(input: string): Buffer {
  const trimmed = input.trim();
  try {
    const b64 = Buffer.from(trimmed, 'base64');
    if (b64.length === 32) return b64;
  } catch {
    /* ignore */
  }
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) return Buffer.from(trimmed, 'hex');
  if (isProduction) throw new Error('FIELD_ENCRYPTION_KEY must be 32 bytes (base64 or hex)');
  // Development convenience only: derive a stable 32-byte key from the passphrase.
  return createHash('sha256').update(trimmed).digest();
}

export const config = Object.freeze({
  env: env.NODE_ENV,
  isProduction,
  isTest,
  isDevelopment: env.NODE_ENV === 'development',
  port: env.PORT,
  host: env.HOST,
  apiBaseUrl: env.API_BASE_URL.replace(/\/$/, ''),
  appBaseUrl: env.APP_BASE_URL.replace(/\/$/, ''),
  corsOrigins: env.CORS_ORIGIN.split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  databaseUrl: env.DATABASE_URL,
  databasePoolMax: env.DATABASE_POOL_MAX,
  sessionSecret,
  fieldEncryptionKey: parseFieldKey(fieldKeyInput),
  sessionTtlHours: env.SESSION_TTL_HOURS,
  mail: {
    transport: env.MAIL_TRANSPORT,
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE ?? env.SMTP_PORT === 465,
    username: env.SMTP_USERNAME,
    password: env.SMTP_PASSWORD,
    from: env.MAIL_FROM,
    devMailDir: env.DEV_MAIL_DIR,
  },
  hepaid: {
    baseUrl: env.HEPAID_BASE_URL.replace(/\/$/, ''),
    secretKey: env.HEPAID_SECRET_KEY,
    webhookSecret: env.HEPAID_WEBHOOK_SECRET,
    timeoutMs: env.HEPAID_TIMEOUT_MS,
    webhookToleranceSeconds: env.HEPAID_WEBHOOK_TOLERANCE_SECONDS,
  },
  dojah: {
    baseUrl: env.DOJAH_BASE_URL.replace(/\/$/, ''),
    appId: env.DOJAH_APP_ID,
    secretKey: env.DOJAH_SECRET_KEY,
    timeoutMs: env.DOJAH_TIMEOUT_MS,
  },
  cronSecret,
  adminSeedEmail: env.ADMIN_SEED_EMAIL,
  adminSeedPassword: env.ADMIN_SEED_PASSWORD,
  logLevel: env.LOG_LEVEL,
  workerEnabled: env.WORKER_ENABLED ?? !isTest,
  workerIntervalMs: env.WORKER_INTERVAL_MS,
  sentryDsn: env.SENTRY_DSN,
  generatedSecrets,
});

if (config.generatedSecrets.length > 0 && !isTest) {
  // Never print the values; only the names.
  process.stderr.write(
    `[config] Development fallback secrets generated for: ${config.generatedSecrets.join(', ')}. ` +
      `Set these in .env to keep sessions and encrypted fields stable across restarts.\n`,
  );
}

export type AppConfig = typeof config;
