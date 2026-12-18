import { describe, expect, it } from "vitest";

import { isActiveUserStatus } from "@/core/auth/status";

describe("isActiveUserStatus", () => {
  it("permits only active accounts", () => {
    expect(isActiveUserStatus("active")).toBe(true);
    expect(isActiveUserStatus("suspended")).toBe(false);
    expect(isActiveUserStatus("closed")).toBe(false);
    expect(isActiveUserStatus(undefined)).toBe(false);
    expect(isActiveUserStatus(null)).toBe(false);
    expect(isActiveUserStatus("")).toBe(false);
  });
});
