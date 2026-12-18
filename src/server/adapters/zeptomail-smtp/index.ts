import "server-only";

import nodemailer from "nodemailer";

import { env } from "@/server/config/env";
import {
  type EmailProvider,
  EmailConfigurationError,
  type EmailMessage,
} from "@/server/ports/email";

export interface MailTransport {
  sendMail(message: {
    from: string;
    to: string;
    subject: string;
    text: string;
    html?: string;
  }): Promise<{ messageId: string }>;
}

export interface ZeptoMailConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  from: string;
  /** Non-production safety: every recipient is replaced with this address. */
  devSink?: string;
  isProduction: boolean;
}

function createNodemailerTransport(config: ZeptoMailConfig): MailTransport {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    requireTLS: config.port !== 465,
    auth: { user: config.user, pass: config.password },
    pool: true,
    maxConnections: 3,
    maxMessages: 100,
    connectionTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

/**
 * ZeptoMail SMTP adapter. Never imported by core/domain code. Callers inject a
 * transport in tests; production uses nodemailer STARTTLS on port 587.
 */
export function createZeptoMailAdapter(options: {
  config: ZeptoMailConfig;
  transport?: MailTransport;
}): EmailProvider {
  const transport = options.transport ?? createNodemailerTransport(options.config);

  return {
    async send(message: EmailMessage) {
      const to = !options.config.isProduction && options.config.devSink
        ? options.config.devSink
        : message.to;

      const result = await transport.sendMail({
        from: options.config.from,
        to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });

      if (!result?.messageId) {
        throw new Error("email transport did not return a message id");
      }
      return { messageId: result.messageId };
    },
  };
}

/** Builds the adapter from env at send time, so a missing password fails loudly then. */
export function zeptoMailAdapterFromEnv(): EmailProvider {
  let current: { config: ZeptoMailConfig; adapter: EmailProvider } | undefined;

  function resolve(): EmailProvider {
    if (current) return current.adapter;
    const config = env();
    if (!config.SMTP_PASSWORD) {
      throw new EmailConfigurationError(
        "SMTP credentials are not configured (SMTP_PASSWORD is missing).",
      );
    }
    const smtp: ZeptoMailConfig = {
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      user: config.SMTP_USER,
      password: config.SMTP_PASSWORD,
      from: config.SMTP_FROM,
      devSink: config.DEV_EMAIL_SINK,
      isProduction: config.NODE_ENV === "production",
    };
    const adapter = createZeptoMailAdapter({ config: smtp });
    current = { config: smtp, adapter };
    return adapter;
  }

  return {
    send(message) {
      return resolve().send(message);
    },
  };
}
