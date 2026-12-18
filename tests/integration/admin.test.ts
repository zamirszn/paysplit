import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { GET as adminOverviewRoute } from "@/app/api/admin/overview/route";
import { POST as testCreditRoute } from "@/app/api/admin/users/[id]/test-credit/route";
import { getAuth, setAuthForTests } from "@/server/auth";
import { createAuth } from "@/server/auth/config";
import { closeDb, getDb } from "@/server/db/client";
import {
  auditLogs,
  kycVerifications,
  notifications,
  salaryCredits,
  users,
  virtualAccounts,
} from "@/server/db/schema";
import { getOrCreateSalaryAccount } from "@/server/ledger/accounts";
import { getAccountBalance } from "@/server/ledger/balances";
import { createAdminService } from "@/server/services/admin";
import { NotFoundError } from "@/server/services/errors";
import { createRuleService } from "@/server/services/rules";
import { createWalletService } from "@/server/services/wallets";
import { fakeEmailProvider, sessionCookieFrom, createTestUser } from "./helpers/auth";
import { resetAllTables } from "./helpers/db";

const db = getDb();
const adminService = createAdminService({ db });
const walletService = createWalletService({ db });
const ruleService = createRuleService({ db });
const PASSWORD = "AdminPass1234";

async function approvedUser(email = `user-${randomUUID()}@example.com`) {
  const user = await createTestUser({ email });
  await db.insert(kycVerifications).values({
    userId: user.id,
    idType: "BVN",
    idHash: "hash",
    idLast4: "2222",
    status: "APPROVED",
    identityStatus: "PASSED",
    livenessStatus: "PASSED",
  });
  await db.insert(virtualAccounts).values({
    userId: user.id,
    provider: "hepaid",
    reference: `user_${user.id}`,
    providerRef: `va_${user.id}`,
    currency: "NGN",
    bankCode: "035",
    bankName: "Wema Bank",
    accountNumber: "8012345678",
    accountName: "PAYSPLIT / ADA",
    status: "active",
  });
  return user;
}

async function activeWalletRule(userId: string, percentBps = 5_000) {
  const wallet = await walletService.create(userId, { name: "Savings", category: "SAVINGS" });
  const rule = await ruleService.create(userId, {
    name: "Savings rule",
    destinationType: "WALLET",
    walletId: wallet.id,
    method: "PERCENT",
    percentBps,
    priority: 1,
  });
  await ruleService.activate(userId, rule.id);
  return wallet;
}

async function signInAs(role: "user" | "admin", email = `${role}-${randomUUID()}@example.com`) {
  const auth = getAuth();
  const signUpBody = {
    email,
    password: PASSWORD,
    name: "Test User",
    firstName: "Test",
    lastName: "User",
  };
  await auth.api.signUpEmail({ body: signUpBody });
  await db
    .update(users)
    .set({ emailVerified: true, role })
    .where(eq(users.email, email));
  const response = await auth.api.signInEmail({
    body: { email, password: PASSWORD },
    asResponse: true,
  });
  const cookie = sessionCookieFrom(response);
  const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return { cookie, user: row! };
}

function request(path: string, cookie: string, body?: unknown): Request {
  return new Request(`http://localhost:3000${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      cookie,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

beforeEach(async () => {
  await resetAllTables();
  const emailProvider = fakeEmailProvider();
  setAuthForTests(
    createAuth({
      db,
      emailProvider: emailProvider.provider,
      secret: "test-secret-".padEnd(40, "x"),
      baseUrl: "http://localhost:3000",
    }),
  );
});

afterAll(async () => {
  setAuthForTests(undefined);
  await closeDb();
});

describe("admin authorization (FR-29)", () => {
  it("rejects customer sessions from admin endpoints", async () => {
    const customer = await signInAs("user");
    const response = await adminOverviewRoute(request("/api/admin/overview", customer.cookie));

    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("FORBIDDEN");
  });

  it("rejects unauthenticated requests", async () => {
    const response = await adminOverviewRoute(request("/api/admin/overview", ""));
    expect(response.status).toBe(401);
  });
});

describe("admin overview and user list (FR-30)", () => {
  it("counts users, verification and provider salary but not admin test credits", async () => {
    const admin = await signInAs("admin");
    const eligible = await approvedUser();
    await createTestUser(); // unverified customer
    await adminService.recordTestCredit({
      adminUserId: admin.user.id,
      userId: eligible.id,
      amountMinor: 100_000n,
    });

    const overview = await adminService.overview();
    expect(overview.totals.users).toBe(3);
    expect(overview.totals.kycApproved).toBe(1);
    expect(overview.totals.kycPending).toBe(2);
    expect(overview.totals.salaryPaidMinor).toBe("0");
    expect(overview.totals.adminTestPaidMinor).toBe("100000");

    const response = await adminOverviewRoute(request("/api/admin/overview", admin.cookie));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { data: { overview: typeof overview } };
    expect(body.data.overview.totals.users).toBe(3);
  });

  it("flags pay-in eligibility and searches by name or email", async () => {
    const eligible = await approvedUser("ada.eligible@example.com");
    const ineligible = await createTestUser({ email: "ada.unverified@example.com" });

    const found = await adminService.listUsers({ q: "ada.eligible" });
    expect(found.total).toBe(1);
    expect(found.users[0]).toMatchObject({
      id: eligible.id,
      eligibleForPayIn: true,
      ineligibleReason: null,
      kycStatus: "APPROVED",
    });

    const other = await adminService.listUsers({ q: "ada.unverified" });
    expect(other.users[0]).toMatchObject({
      id: ineligible.id,
      eligibleForPayIn: false,
      ineligibleReason: "KYC is not approved.",
    });

    await expect(adminService.getUserDetail(randomUUID())).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("admin test pay-in (FR-32)", () => {
  it("records an isolated admin_test credit, posts the ledger and runs the split", async () => {
    const adminUser = await createTestUser({ role: "admin", email: `admin-${randomUUID()}@example.com` });
    const user = await approvedUser();
    const wallet = await activeWalletRule(user.id, 5_000);

    const result = await adminService.recordTestCredit({
      adminUserId: adminUser.id,
      userId: user.id,
      amountMinor: 100_000n,
    });

    expect(result.creditId).toBeTruthy();
    expect(result.source).toBe("admin_test");
    expect(result.execution?.status).toBe("SUCCESSFUL");
    expect(result.execution?.allocatedMinor).toBe("50000");

    const [credit] = await db
      .select()
      .from(salaryCredits)
      .where(eq(salaryCredits.id, result.creditId));
    expect(credit).toMatchObject({
      source: "admin_test",
      adminUserId: adminUser.id,
      amountMinor: 100_000n,
    });
    expect(credit?.adminRunId).not.toBeNull();
    expect(credit?.providerReference).toMatch(/^admin_test:/);

    const salary = await getOrCreateSalaryAccount(db, user.id);
    expect((await getAccountBalance(db, salary.id))?.balanceMinor).toBe(50_000n);
    expect((await walletService.get(user.id, wallet.id)).balanceMinor).toBe("50000");

    // Test activity must not be announced to the user as a real salary.
    const salaryNotifications = await db
      .select()
      .from(notifications)
      .where(eq(notifications.dedupeKey, `salary:${result.creditId}`));
    expect(salaryNotifications).toHaveLength(0);

    const [audit] = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, "admin.salary_test_credit"));
    expect(audit).toMatchObject({
      actorUserId: adminUser.id,
      actorRole: "admin",
      entityId: result.creditId,
    });
    expect(audit?.metadata).toMatchObject({ amountMinor: "100000" });
  });

  it("refuses users who are not KYC-approved or lack an active salary account", async () => {
    const adminUser = await createTestUser({ role: "admin", email: `admin-${randomUUID()}@example.com` });
    const unverified = await createTestUser();

    await expect(
      adminService.recordTestCredit({
        adminUserId: adminUser.id,
        userId: unverified.id,
        amountMinor: 10_000n,
      }),
    ).rejects.toMatchObject({ code: "KYC_REQUIRED" });

    const approvedNoAccount = await createTestUser();
    await db.insert(kycVerifications).values({
      userId: approvedNoAccount.id,
      idType: "BVN",
      idHash: "hash",
      idLast4: "3333",
      status: "APPROVED",
      identityStatus: "PASSED",
      livenessStatus: "PASSED",
    });
    await expect(
      adminService.recordTestCredit({
        adminUserId: adminUser.id,
        userId: approvedNoAccount.id,
        amountMinor: 10_000n,
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("validates the amount and enforces the route's admin gate", async () => {
    const user = await approvedUser();
    await activeWalletRule(user.id);

    await expect(
      adminService.recordTestCredit({
        adminUserId: user.id,
        userId: user.id,
        amountMinor: 0n,
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    const customer = await signInAs("user");
    const forbidden = await testCreditRoute(
      request(`/api/admin/users/${user.id}/test-credit`, customer.cookie, {
        amountMinor: "10000",
      }),
      { params: Promise.resolve({ id: user.id }) },
    );
    expect(forbidden.status).toBe(403);

    const admin = await signInAs("admin");
    const created = await testCreditRoute(
      request(`/api/admin/users/${user.id}/test-credit`, admin.cookie, {
        amountMinor: "10000",
      }),
      { params: Promise.resolve({ id: user.id }) },
    );
    expect(created.status).toBe(201);
    const body = (await created.json()) as { data: { creditId: string; execution: { status: string } } };
    expect(body.data.creditId).toBeTruthy();
    expect(body.data.execution.status).toBe("SUCCESSFUL");
  });
});
