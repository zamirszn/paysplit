import type { KycIdType } from "@/server/ports/verification";

export type ProviderVirtualAccountStatus = "PENDING" | "ACTIVE" | "FAILED";

export interface CreateVirtualAccountInput {
  /** Our reference, unique per user: `user_<uuid>`. */
  reference: string;
  customer: {
    email: string;
    name: string;
    externalId: string;
  };
  accountName: string;
  currency: "NGN";
  identity: {
    type: KycIdType;
    number: string;
  };
  metadata?: Record<string, string>;
}

export interface ProviderVirtualAccount {
  providerRef: string;
  reference: string;
  status: ProviderVirtualAccountStatus;
  currency: string;
  bankCode?: string;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
  failureReason?: string;
}

export interface Bank {
  code: string;
  name: string;
  logoUrl?: string;
}

export interface ResolveAccountInput {
  bankCode: string;
  accountNumber: string;
}

export interface ResolvedAccount {
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
}

export type ProviderTransferStatus =
  | "PENDING"
  | "PROCESSING"
  | "SUCCEEDED"
  | "FAILED"
  | "REVERSED";

export interface TransferRecipient {
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
}

export interface TransferInput {
  reference: string;
  amountMinor: bigint;
  currency: "NGN";
  recipient: TransferRecipient;
  narration?: string;
  metadata?: Record<string, string>;
}

export interface ProviderTransfer {
  providerRef?: string;
  reference: string;
  status: ProviderTransferStatus;
  feeMinor?: bigint;
  failureReason?: string;
}

/**
 * Payments port. The HePaid adapter implements it; core/services never import
 * the vendor SDK or HTTP client.
 */
export interface PaymentProvider {
  createVirtualAccount(
    input: CreateVirtualAccountInput,
    idempotencyKey: string,
  ): Promise<ProviderVirtualAccount>;
  getVirtualAccount(reference: string): Promise<ProviderVirtualAccount>;
  listBanks(): Promise<Bank[]>;
  resolveBankAccount(input: ResolveAccountInput): Promise<ResolvedAccount>;
  transfer(input: TransferInput, idempotencyKey: string): Promise<ProviderTransfer>;
  getTransfer(reference: string): Promise<ProviderTransfer>;
}

/** Misconfiguration / bad key: retrying is pointless, ops must fix it. */
export class PaymentConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentConfigurationError";
  }
}

/** A definitive rejection for this request (validation, gateway refused). */
export class PaymentRejectedError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "PaymentRejectedError";
    this.code = code;
  }
}

/** Timeout / 5xx / rate limit / unknown outcome: reconcile before retrying. */
export class PaymentUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentUnavailableError";
  }
}
