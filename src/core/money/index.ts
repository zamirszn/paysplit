/**
 * Money is integer minor units (kobo for NGN) in a bigint. This module is pure:
 * no I/O, no provider imports. Percentages are basis points (10000 = 100%).
 */
export const SUPPORTED_CURRENCIES = ["NGN"] as const;
export type Currency = (typeof SUPPORTED_CURRENCIES)[number];

export const DEFAULT_CURRENCY: Currency = "NGN";
export const BASIS_POINTS_PER_UNIT = 10_000n;
export const MINOR_UNITS_PER_MAJOR = 100n;

export interface Money {
  readonly minor: bigint;
  readonly currency: Currency;
}

export function isCurrency(value: string): value is Currency {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(value);
}

export function assertCurrency(value: string): Currency {
  if (!isCurrency(value)) {
    throw new RangeError(`Unsupported currency: ${value}`);
  }
  return value;
}

export function money(minor: bigint, currency: Currency = DEFAULT_CURRENCY): Money {
  return { minor, currency };
}

function assertNonNegative(minor: bigint, label: string): void {
  if (typeof minor !== "bigint") {
    throw new TypeError(`${label} must be a bigint`);
  }
  if (minor < 0n) {
    throw new RangeError(`${label} must not be negative`);
  }
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new RangeError(`Currency mismatch: ${a.currency} vs ${b.currency}`);
  }
}

/** a + b. Throws on currency mismatch. */
export function add(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return { minor: a.minor + b.minor, currency: a.currency };
}

/** a - b. Throws on currency mismatch or a negative result. */
export function subtract(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  const result = a.minor - b.minor;
  if (result < 0n) {
    throw new RangeError("Money subtraction would be negative");
  }
  return { minor: result, currency: a.currency };
}

/** -1, 0 or 1. Throws on currency mismatch. */
export function compare(a: Money, b: Money): -1 | 0 | 1 {
  assertSameCurrency(a, b);
  if (a.minor < b.minor) return -1;
  if (a.minor > b.minor) return 1;
  return 0;
}

export function isZero(m: Money): boolean {
  return m.minor === 0n;
}

export function min(a: Money, b: Money): Money {
  return compare(a, b) <= 0 ? a : b;
}

export function assertNonNegativeMoney(m: Money, label = "amount"): Money {
  assertNonNegative(m.minor, label);
  return m;
}

/**
 * floor(minor * bps / 10000) using BigInt. Never over-allocates.
 * bps must be an integer in [0, 10000].
 */
export function percentOfMinor(minor: bigint, bps: number | bigint): bigint {
  assertNonNegative(minor, "minor");
  if (typeof bps === "number" && !Number.isInteger(bps)) {
    throw new RangeError("basis points must be an integer");
  }
  const bpsBig = typeof bps === "bigint" ? bps : BigInt(bps);
  if (bpsBig < 0n || bpsBig > BASIS_POINTS_PER_UNIT) {
    throw new RangeError("basis points must be between 0 and 10000");
  }
  return (minor * bpsBig) / BASIS_POINTS_PER_UNIT;
}

/**
 * Parses a human amount ("1,234.56", "1234", "0.01") into minor units.
 * Rejects negatives, empty input, more than 2 decimal places and malformed
 * grouping. Accepts up to 2 decimal places; no float ever touches the value.
 */
export function parseAmount(input: string): bigint {
  if (typeof input !== "string") throw new TypeError("amount must be a string");
  const value = input.trim();
  if (value.length === 0) throw new RangeError("amount is required");
  if (value.startsWith("-")) throw new RangeError("amount must not be negative");

  const plain = /^\d+(?:\.\d{1,2})?$/;
  const grouped = /^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/;
  if (!plain.test(value) && !grouped.test(value)) {
    throw new RangeError('amount must be a positive number with at most 2 decimal places (e.g. "1234.56")');
  }

  const [wholePart, fractionPart = ""] = value.replaceAll(",", "").split(".");
  const fraction = fractionPart.padEnd(2, "0");
  return BigInt(wholePart ?? "0") * MINOR_UNITS_PER_MAJOR + BigInt(fraction);
}

const groupingFormatter = new Intl.NumberFormat("en-NG", {
  useGrouping: true,
  maximumFractionDigits: 0,
});

function currencySymbol(currency: Currency): string {
  const parts = new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
  }).formatToParts(0n);
  return parts.find((part) => part.type === "currency")?.value ?? currency;
}

/**
 * Formats minor units as "₦1,234.56" without converting to a JS number:
 * integer division for the major part, padding for the fraction.
 */
export function formatMinor(minor: bigint, currency: Currency = DEFAULT_CURRENCY): string {
  if (typeof minor !== "bigint") throw new TypeError("minor must be a bigint");
  const negative = minor < 0n;
  const absolute = negative ? -minor : minor;
  const major = absolute / MINOR_UNITS_PER_MAJOR;
  const fraction = (absolute % MINOR_UNITS_PER_MAJOR).toString().padStart(2, "0");
  const grouped = groupingFormatter.format(major);
  return `${negative ? "-" : ""}${currencySymbol(currency)}${grouped}.${fraction}`;
}

/**
 * ASCII-safe money formatting for PDFs and CSV, which must not rely on the
 * `₦` glyph being present in a standard font. Example: `NGN 1,234.56`.
 */
export function formatMinorAscii(minor: bigint, currency: Currency = DEFAULT_CURRENCY): string {
  if (typeof minor !== "bigint") throw new TypeError("minor must be a bigint");
  const negative = minor < 0n;
  const absolute = negative ? -minor : minor;
  const major = absolute / MINOR_UNITS_PER_MAJOR;
  const fraction = (absolute % MINOR_UNITS_PER_MAJOR).toString().padStart(2, "0");
  const grouped = groupingFormatter.format(major);
  return `${negative ? "-" : ""}${currency} ${grouped}.${fraction}`;
}

/** API serialisation: minor units cross the wire as strings. */
export function toMinorString(minor: bigint): string {
  return minor.toString();
}

/** Strict API deserialisation: canonical non-negative integer string only. */
export function fromMinorString(value: string): bigint {
  if (typeof value !== "string" || !/^(0|[1-9]\d*)$/.test(value)) {
    throw new RangeError("minor amount must be a non-negative integer string");
  }
  return BigInt(value);
}
