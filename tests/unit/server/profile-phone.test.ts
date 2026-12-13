import { describe, expect, it } from "vitest";

import { normalizePhone } from "@/server/services/profile";

describe("normalizePhone — Nigeria", () => {
  it("normalises local, international and 234-prefixed numbers to E.164", () => {
    expect(normalizePhone("NG", "07012345678")).toBe("+2347012345678");
    expect(normalizePhone("NG", "0701 234 5678")).toBe("+2347012345678");
    expect(normalizePhone("NG", "+2347012345678")).toBe("+2347012345678");
    expect(normalizePhone("NG", "2347012345678")).toBe("+2347012345678");
    expect(normalizePhone("NG", "08012345678")).toBe("+2348012345678");
    expect(normalizePhone("NG", "09012345678")).toBe("+2349012345678");
  });

  it("rejects landlines, short numbers and wrong prefixes", () => {
    for (const input of ["0123456789", "0701234567", "06012345678", "070123456789", "abc"]) {
      expect(() => normalizePhone("NG", input), input).toThrow();
    }
  });
});

describe("normalizePhone — international", () => {
  it("accepts E.164", () => {
    expect(normalizePhone("GB", "+447700900123")).toBe("+447700900123");
    expect(normalizePhone("US", "+14155550123")).toBe("+14155550123");
  });

  it("rejects non-E.164 values", () => {
    for (const input of ["07700900123", "12345", "+0123456789"]) {
      expect(() => normalizePhone("GB", input), input).toThrow();
    }
  });
});
