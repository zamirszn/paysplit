export interface FieldErrors {
  [field: string]: string[];
}

/** Base class for expected, mapped errors. Never contains secrets or PII. */
export class AppError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fieldErrors?: FieldErrors;
  readonly retryAfterSeconds?: number;

  constructor(
    code: string,
    message: string,
    status: number,
    options: { fieldErrors?: FieldErrors; retryAfterSeconds?: number } = {},
  ) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.status = status;
    this.fieldErrors = options.fieldErrors;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export class ValidationError extends AppError {
  constructor(message = "The request is invalid.", fieldErrors?: FieldErrors) {
    super("VALIDATION_ERROR", message, 400, { fieldErrors });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "You need to sign in to continue.") {
    super("UNAUTHORIZED", message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You are not allowed to perform this action.") {
    super("FORBIDDEN", message, 403);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Not found.") {
    super("NOT_FOUND", message, 404);
  }
}

export class ConflictError extends AppError {
  constructor(code: string, message: string) {
    super(code, message, 409);
  }
}

export class RateLimitError extends AppError {
  constructor(retryAfterSeconds: number) {
    super("RATE_LIMITED", "Too many requests. Please try again shortly.", 429, {
      retryAfterSeconds: Math.max(1, Math.ceil(retryAfterSeconds)),
    });
  }
}

export class KycRequiredError extends AppError {
  constructor(message = "Complete identity verification to use this feature.") {
    super("KYC_REQUIRED", message, 403);
  }
}

export class EmailVerificationRequiredError extends AppError {
  constructor(message = "Verify your email address to continue.") {
    super("EMAIL_VERIFICATION_REQUIRED", message, 403);
  }
}

export class UnsupportedRegionError extends AppError {
  constructor(message = "Identity verification is not available for your country yet.") {
    super("UNSUPPORTED_REGION", message, 422);
  }
}

export class KycFlowError extends AppError {
  constructor(code: string, message: string, status = 409) {
    super(code, message, status);
  }
}

export class ProviderUnavailableError extends AppError {
  constructor(message = "The provider is temporarily unavailable. Please try again.") {
    super("PROVIDER_UNAVAILABLE", message, 503);
  }
}

export class ProviderConfigurationError extends AppError {
  constructor(message = "This provider is not configured yet. Contact support.") {
    super("PROVIDER_NOT_CONFIGURED", message, 503);
  }
}
