import {
  type CreateVirtualAccountInput,
  type PaymentProvider,
  type ProviderVirtualAccount,
  type ProviderVirtualAccountStatus,
  PaymentConfigurationError,
  PaymentRejectedError,
  PaymentUnavailableError,
} from "@/server/ports/payment";

export interface HePaidConfig {
  baseUrl: string;
  secretKey: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

interface HePaidError {
  code?: string;
  message?: string;
}

interface HePaidEnvelope<T> {
  success?: boolean;
  data?: T | null;
  error?: HePaidError | null;
}

interface HePaidAccount {
  bankCode?: string;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
}

interface HePaidVirtualAccountDto {
  id?: string;
  reference?: string;
  status?: string;
  currency?: string;
  accountName?: string;
  accounts?: HePaidAccount[];
  failureReason?: string | null;
}

const RETRYABLE_STATUSES = new Set([408, 424, 425, 429, 500, 502, 503, 504]);
const CONFIGURATION_STATUSES = new Set([401, 403]);

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, "")}${path}`;
}

function normaliseStatus(status: string | undefined): ProviderVirtualAccountStatus {
  switch ((status ?? "").toLowerCase()) {
    case "active":
      return "ACTIVE";
    case "failed":
    case "deallocated":
      return "FAILED";
    case "pending":
    default:
      return "PENDING";
  }
}

function toAccount(dto: HePaidVirtualAccountDto): ProviderVirtualAccount {
  const primary = dto.accounts?.[0];
  const status = normaliseStatus(dto.status);

  if (status === "ACTIVE" && (!primary?.bankCode || !primary.accountNumber)) {
    // Never persist an "active" account with no payable details.
    throw new PaymentUnavailableError("provider returned an active account without details");
  }

  if (!dto.reference || !dto.id) {
    throw new PaymentUnavailableError("provider response is missing identifiers");
  }

  return {
    providerRef: dto.id,
    reference: dto.reference,
    status,
    currency: dto.currency ?? "NGN",
    bankCode: primary?.bankCode,
    bankName: primary?.bankName,
    accountNumber: primary?.accountNumber,
    accountName: primary?.accountName ?? dto.accountName,
    failureReason: dto.failureReason ?? undefined,
  };
}

/**
 * HePaid adapter built strictly from docs/provider-notes/hepaid.md. Amounts are
 * never sent here yet (Phase 3 is collection accounts only). Secrets and raw
 * provider bodies never appear in thrown errors.
 */
export function createHePaidAdapter(config: HePaidConfig): PaymentProvider {
  const fetchImpl = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? 15_000;

  async function call(path: string, init: RequestInit): Promise<HePaidEnvelope<unknown>> {
    let response: Response;
    try {
      response = await fetchImpl(joinUrl(config.baseUrl, path), {
        ...init,
        headers: {
          Authorization: `Bearer ${config.secretKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
          ...(init.headers ?? {}),
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new PaymentUnavailableError("provider request failed");
    }

    let body: HePaidEnvelope<unknown> | null = null;
    try {
      body = (await response.json()) as HePaidEnvelope<unknown>;
    } catch {
      body = null;
    }

    const code = body?.error?.code;

    if (CONFIGURATION_STATUSES.has(response.status)) {
      throw new PaymentConfigurationError("provider rejected credentials");
    }
    if (response.status === 409 && code === "idempotency_in_progress") {
      throw new PaymentUnavailableError("provider is still processing this idempotency key");
    }
    if (RETRYABLE_STATUSES.has(response.status)) {
      throw new PaymentUnavailableError("provider is temporarily unavailable");
    }
    if (!body) {
      throw new PaymentUnavailableError("provider returned an unreadable response");
    }
    if (code === "idempotency_key_reused") {
      throw new PaymentConfigurationError("idempotency key reused with a different request");
    }
    if (!response.ok || body.success === false) {
      throw new PaymentRejectedError(
        code ?? `http_${response.status}`,
        body.error?.message ?? "provider rejected the request",
      );
    }
    return body;
  }

  return {
    async createVirtualAccount(
      input: CreateVirtualAccountInput,
      idempotencyKey: string,
    ): Promise<ProviderVirtualAccount> {
      const body = await call("/virtual-accounts", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({
          reference: input.reference,
          customer: input.customer,
          accountName: input.accountName,
          currency: input.currency,
          identity: { type: input.identity.type, number: input.identity.number },
          metadata: input.metadata,
        }),
      });

      if (!body.data || typeof body.data !== "object") {
        throw new PaymentUnavailableError("provider response is missing data");
      }
      return toAccount(body.data as HePaidVirtualAccountDto);
    },

    async getVirtualAccount(reference: string): Promise<ProviderVirtualAccount> {
      const body = await call(
        `/virtual-accounts/${encodeURIComponent(reference)}`,
        { method: "GET" },
      );
      if (!body.data || typeof body.data !== "object") {
        throw new PaymentUnavailableError("provider response is missing data");
      }
      return toAccount(body.data as HePaidVirtualAccountDto);
    },
  };
}
