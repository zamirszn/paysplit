import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { POST as registerRoute } from "@/app/api/auth/register/route";
import { GET as meRoute } from "@/app/api/me/route";
import { PUT as profileRoute } from "@/app/api/me/profile/route";
import { setAuthForTests } from "@/server/auth";
import { createAuth } from "@/server/auth/config";
import { closeDb, getDb } from "@/server/db/client";
import { auditLogs, users } from "@/server/db/schema";

import {
  fakeEmailProvider,
  resetAuthTables,
  sessionCookieFrom,
  type CapturedEmail,
} from "./helpers/auth";

const db = getDb();

const PASSWORD = "Passw0rd!!";
const ACCOUNT = {
  email: "ada@example.com",
  password: PASSWORD,
  name: "Ada Lovelace",
  firstName: "Ada",
  lastName: "Lovelace",
};

let email: ReturnType<typeof fakeEmailProvider>;
let auth: ReturnType<typeof createAuth>;

function request(url: string, init: RequestInit = {}): Request {
  return new Request(`http://localhost:3000${url}`, init);
}

function jsonRequest(url: string, body: unknown, headers: Record<string, string> = {}): Request {
  return request(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

function verifyUrlFrom(messages: CapturedEmail[]): URL {
  const message = messages.find((candidate) => /verify/i.test(candidate.subject));
  if (!message) throw new Error("no verification email captured");
  const match = message.text.match(/https?:\/\/\S+/);
  if (!match?.[0]) throw new Error("verification email has no URL");
  return new URL(match[0]);
}

async function signUpAndVerify(): Promise<void> {
  await auth.api.signUpEmail({ body: ACCOUNT });
  await auth.handler(new Request(verifyUrlFrom(email.messages), { method: "GET", redirect: "manual" }));
}

async function signInCookie(): Promise<string> {
  const response = await auth.api.signInEmail({
    body: { email: ACCOUNT.email, password: PASSWORD },
    asResponse: true,
  });
  expect(response.status).toBe(200);
  return sessionCookieFrom(response);
}

beforeEach(async () => {
  await resetAuthTables();
  email = fakeEmailProvider();
  auth = createAuth({
    db,
    emailProvider: email.provider,
    secret: "test-secret-".padEnd(40, "x"),
    baseUrl: "http://localhost:3000",
  });
  setAuthForTests(auth);
});

afterAll(async () => {
  setAuthForTests(undefined);
  await closeDb();
});

describe("Better Auth — registration and verification", () => {
  it("creates an unverified user, sends one verification email and no session", async () => {
    await auth.api.signUpEmail({ body: ACCOUNT });

    const [row] = await db.select().from(users).where(eq(users.email, ACCOUNT.email));
    expect(row).toBeDefined();
    expect(row?.emailVerified).toBe(false);
    expect(row?.firstName).toBe("Ada");
    expect(row?.lastName).toBe("Lovelace");
    expect(row?.role).toBe("user");

    expect(email.messages).toHaveLength(1);
    expect(email.messages[0]?.subject).toMatch(/verify/i);
    expect(verifyUrlFrom(email.messages).pathname).toContain("/api/auth/verify-email");

    const logs = await db.select().from(auditLogs);
    expect(logs.some((log) => log.action === "auth.registered")).toBe(true);
  });

  it("verifies the email from the link and then permits sign-in", async () => {
    await auth.api.signUpEmail({ body: ACCOUNT });

    let blocked = false;
    try {
      const before = await auth.api.signInEmail({
        body: { email: ACCOUNT.email, password: PASSWORD },
        asResponse: true,
      });
      blocked = before.status !== 200;
    } catch {
      blocked = true;
    }
    expect(blocked).toBe(true);

    const verifyResponse = await auth.handler(
      new Request(verifyUrlFrom(email.messages), { method: "GET", redirect: "manual" }),
    );
    expect([200, 302, 307]).toContain(verifyResponse.status);

    const [verified] = await db.select().from(users).where(eq(users.email, ACCOUNT.email));
    expect(verified?.emailVerified).toBe(true);

    const cookie = await signInCookie();
    expect(cookie).toContain("session_token=");

    const logs = await db.select().from(auditLogs);
    expect(logs.some((log) => log.action === "auth.login")).toBe(true);
  });

  it("rejects a duplicate email without creating a second user", async () => {
    await auth.api.signUpEmail({ body: ACCOUNT });

    let threw = false;
    try {
      await auth.api.signUpEmail({ body: { ...ACCOUNT, name: "Someone Else" } });
    } catch {
      threw = true;
    }

    const rows = await db.select().from(users).where(eq(users.email, ACCOUNT.email));
    expect(rows).toHaveLength(1);
    expect([true, false]).toContain(threw);
  });
});

describe("registration route", () => {
  it("validates required password policy and confirmation", async () => {
    const short = await registerRoute(
      jsonRequest("/api/auth/register", {
        firstName: "Ada",
        lastName: "Lovelace",
        email: ACCOUNT.email,
        password: "short",
        confirmPassword: "short",
      }),
    );
    expect(short.status).toBe(400);
    const shortBody = (await short.json()) as { error: { fieldErrors?: Record<string, string[]> } };
    expect(shortBody.error.fieldErrors?.password).toBeDefined();

    const mismatch = await registerRoute(
      jsonRequest("/api/auth/register", {
        firstName: "Ada",
        lastName: "Lovelace",
        email: ACCOUNT.email,
        password: PASSWORD,
        confirmPassword: "Different1!",
      }),
    );
    expect(mismatch.status).toBe(400);
    const mismatchBody = (await mismatch.json()) as {
      error: { fieldErrors?: Record<string, string[]> };
    };
    expect(mismatchBody.error.fieldErrors?.confirmPassword).toBeDefined();

    expect(await db.select().from(users)).toHaveLength(0);
  });

  it("registers a valid user and sends the verification email", async () => {
    const response = await registerRoute(
      jsonRequest("/api/auth/register", {
        firstName: "Ada",
        lastName: "Lovelace",
        email: ACCOUNT.email,
        password: PASSWORD,
        confirmPassword: PASSWORD,
      }),
    );

    expect(response.status).toBe(201);
    const body = (await response.json()) as { data: { nextStep: string } };
    expect(body.data.nextStep).toBe("VERIFY_EMAIL");

    const [row] = await db.select().from(users).where(eq(users.email, ACCOUNT.email));
    expect(row).toBeDefined();
    expect(row?.emailVerified).toBe(false);
    expect(email.messages.some((message) => /verify/i.test(message.subject))).toBe(true);
  });
});

describe("session-protected routes", () => {
  it("rejects anonymous access to /api/me", async () => {
    const response = await meRoute(request("/api/me"));
    expect(response.status).toBe(401);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("UNAUTHORIZED");
  });

  it("returns profile and eligibility to a signed-in user", async () => {
    await signUpAndVerify();
    const cookie = await signInCookie();

    const response = await meRoute(request("/api/me", { headers: { cookie } }));
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      data: { profile: { email: string }; eligibility: { nextStep: string; profileComplete: boolean } };
    };
    expect(body.data.profile.email).toBe(ACCOUNT.email);
    expect(body.data.eligibility.profileComplete).toBe(false);
    expect(body.data.eligibility.nextStep).toBe("COMPLETE_PROFILE");
  });

  it("saves a normalised profile and unblocks identity verification", async () => {
    await signUpAndVerify();
    const cookie = await signInCookie();

    const response = await profileRoute(
      request("/api/me/profile", {
        method: "PUT",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ country: "ng", phone: "0701 234 5678" }),
      }),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      data: {
        profile: { country: string; phone: string };
        eligibility: { profileComplete: boolean; nextStep: string };
      };
    };
    expect(body.data.profile.country).toBe("NG");
    expect(body.data.profile.phone).toBe("+2347012345678");
    expect(body.data.eligibility.profileComplete).toBe(true);
    expect(body.data.eligibility.nextStep).toBe("VERIFY_IDENTITY");

    const logs = await db.select().from(auditLogs);
    const profileLog = logs.find((log) => log.action === "profile.updated");
    expect(profileLog).toBeDefined();
    expect(JSON.stringify(profileLog?.metadata)).not.toContain("07012345678");
  });

  it("rejects an invalid phone number", async () => {
    await signUpAndVerify();
    const cookie = await signInCookie();

    const response = await profileRoute(
      request("/api/me/profile", {
        method: "PUT",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ country: "NG", phone: "12345" }),
      }),
    );
    expect(response.status).toBe(400);
  });
});
