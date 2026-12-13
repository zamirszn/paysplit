import { describe, expect, it } from "vitest";

import {
  escapeEmailHtml,
  passwordResetTemplate,
  verifyEmailTemplate,
} from "@/server/email/templates";

describe("verifyEmailTemplate", () => {
  it("contains a single clear action link", () => {
    const email = verifyEmailTemplate({
      recipientName: "Ada",
      url: "https://app.example/api/auth/verify-email?token=abc",
      expiresInMinutes: 60,
    });

    expect(email.subject).toMatch(/verify/i);
    expect(email.text).toContain("https://app.example/api/auth/verify-email?token=abc");
    expect(email.html).toContain('href="https://app.example/api/auth/verify-email?token=abc"');
    expect(email.text).toContain("60 minutes");
  });

  it("escapes user-controlled HTML in the name and URL", () => {
    const email = verifyEmailTemplate({
      recipientName: '<script>alert("x")</script>',
      url: 'https://app.example/?a="><img src=x onerror=alert(1)>',
      expiresInMinutes: 60,
    });

    expect(email.html).not.toContain("<script>");
    expect(email.html).not.toContain("<img src=x");
    expect(email.html).toContain("&lt;script&gt;");
    expect(email.html).toContain("&quot;&gt;&lt;img");
  });
});

describe("passwordResetTemplate", () => {
  it("renders a single-use, expiring link", () => {
    const email = passwordResetTemplate({
      recipientName: "Ada",
      url: "https://app.example/api/auth/reset-password/token",
      expiresInMinutes: 60,
    });
    expect(email.subject).toMatch(/reset/i);
    expect(email.text).toContain("can be used once");
    expect(email.html).toContain('href="https://app.example/api/auth/reset-password/token"');
  });
});

describe("escapeEmailHtml", () => {
  it("escapes all five HTML-sensitive characters", () => {
    expect(escapeEmailHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
  });
});
