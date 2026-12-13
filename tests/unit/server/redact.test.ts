import { describe, expect, it } from "vitest";

import { isSensitiveKey, redactMetadata } from "@/server/security/redact";

describe("redactMetadata", () => {
  it("redacts sensitive keys at every depth", () => {
    const redacted = redactMetadata({
      country: "NG",
      password: "hunter2",
      nested: {
        bvn: "22222222222",
        nin: "70123456789",
        idNumber: "70123456789",
        selfieBase64: "abc",
        authorization: "Bearer x",
        note: "safe",
      },
      list: [{ token: "abc" }, { amount: 100 }],
    });

    expect(redacted.country).toBe("NG");
    expect(redacted.password).toBe("[REDACTED]");
    expect(redacted.nested).toEqual({
      bvn: "[REDACTED]",
      nin: "[REDACTED]",
      idNumber: "[REDACTED]",
      selfieBase64: "[REDACTED]",
      authorization: "[REDACTED]",
      note: "safe",
    });
    expect(redacted.list).toEqual([{ token: "[REDACTED]" }, { amount: 100 }]);
  });

  it("does not mutate the input and handles undefined", () => {
    const input = { password: "secret", keep: 1 };
    const output = redactMetadata(input);
    expect(input.password).toBe("secret");
    expect(output.keep).toBe(1);
    expect(redactMetadata(undefined)).toEqual({});
  });

  it("truncates absurd depth", () => {
    let value: Record<string, unknown> = { fine: true };
    for (let i = 0; i < 10; i += 1) value = { nested: value };
    expect(JSON.stringify(redactMetadata(value))).toContain("TRUNCATED");
  });

  it("classifies key names", () => {
    expect(isSensitiveKey("accountNumber")).toBe(true);
    expect(isSensitiveKey("apiKey")).toBe(true);
    expect(isSensitiveKey("idLast4")).toBe(false);
    expect(isSensitiveKey("country")).toBe(false);
  });
});
