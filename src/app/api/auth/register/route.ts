import { z } from "zod";

import { getAuth } from "@/server/auth";
import { EmailConfigurationError } from "@/server/ports/email";
import { getDb } from "@/server/db/client";
import { assertSameOrigin, clientIp, handle, parseJson } from "@/server/http/handler";
import { consumeRateLimit } from "@/server/security/rate-limit";
import {
  ProviderConfigurationError,
  ProviderUnavailableError,
  RateLimitError,
  ValidationError,
} from "@/server/services/errors";

const registerSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required.").max(50),
    lastName: z.string().trim().min(1, "Last name is required.").max(50),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "Enter a valid email address."),
    password: z
      .string()
      .min(10, "Use at least 10 characters.")
      .max(128, "Use at most 128 characters.")
      .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), "Use at least one letter and one number."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords must match.",
  });

/**
 * Registration wrapper around Better Auth's sign-up endpoint. Adds zod
 * validation, first/last-name requirements, password policy and IP rate
 * limiting while keeping Better Auth's hashing, verification email and
 * anti-enumeration behaviour.
 */
export async function POST(request: Request): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);

    const body = await parseJson(request, registerSchema);

    const limited = await consumeRateLimit(getDb(), `auth:register:${clientIp(request)}`, {
      limit: 5,
      windowSeconds: 10 * 60,
    });
    if (!limited.allowed) throw new RateLimitError(limited.retryAfterSeconds);

    try {
      // firstName/lastName are input:false on Better Auth's user model so
      // /api/auth/update-user cannot mutate them; the user.create.before hook
      // reads these validated values from the sign-up request body.
      const signUpBody = {
        email: body.email,
        password: body.password,
        name: `${body.firstName} ${body.lastName}`,
        firstName: body.firstName,
        lastName: body.lastName,
      };
      const response = await getAuth().api.signUpEmail({
        body: signUpBody,
        headers: request.headers,
        asResponse: true,
      });

      if (!response.ok) {
        if (response.status >= 500) throw new ProviderUnavailableError();
        // Do not reveal whether an account already exists.
        throw new ValidationError(
          "We could not create your account. If you already have one, sign in or reset your password.",
        );
      }
    } catch (error) {
      if (error instanceof EmailConfigurationError) {
        throw new ProviderConfigurationError("Email delivery is not configured yet.");
      }
      throw error;
    }

    return Response.json({ data: { nextStep: "VERIFY_EMAIL", email: body.email } }, { status: 201 });
  });
}
