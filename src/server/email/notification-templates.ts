import { escapeEmailHtml, type RenderedEmail } from "@/server/email/templates";

export interface NotificationEmailInput {
  recipientName: string;
  title: string;
  body: string;
  link?: string;
  linkLabel?: string;
}

/**
 * Renders an in-app notification as a transactional email. Every interpolated
 * value is HTML-escaped; the body is authored server-side (no user HTML).
 */
export function notificationEmailTemplate({
  recipientName,
  title,
  body,
  link,
  linkLabel = "Open PaySplit",
}: NotificationEmailInput): RenderedEmail {
  const name = escapeEmailHtml(recipientName);
  const safeTitle = escapeEmailHtml(title);
  const safeBody = escapeEmailHtml(body).replaceAll("\n", "<br />");
  const href = link ? escapeEmailHtml(link) : null;

  const text = [
    `Hi ${recipientName},`,
    "",
    title,
    "",
    body,
    ...(link ? ["", `${linkLabel}: ${link}`] : []),
    "",
    "For security, sign in to PaySplit to view your account. We never ask for your BVN, NIN, password or a one-time code by email.",
    "",
    "PaySplit",
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
  <body style="font-family: system-ui, sans-serif; line-height: 1.5; color: #111; max-width: 560px; margin: 0 auto; padding: 24px;">
    <h1 style="font-size: 20px; margin: 0 0 16px;">${safeTitle}</h1>
    <p>Hi ${name},</p>
    <p>${safeBody}</p>
    ${href ? `<p><a href="${href}" style="display:inline-block;padding:10px 16px;background:#111;color:#fff;text-decoration:none;border-radius:6px;">${escapeEmailHtml(linkLabel)}</a></p>` : ""}
    <p style="color:#555;font-size:13px;">For security, sign in to PaySplit to view your account. We never ask for your BVN, NIN, password or a one-time code by email.</p>
    <p>PaySplit</p>
  </body>
</html>`;

  return { subject: title, text, html };
}
