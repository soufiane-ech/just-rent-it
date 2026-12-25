import "server-only";
import { type AbstractIntlMessages, createTranslator } from "next-intl";
import { directionOf, isLocale, type Locale } from "@/i18n/config";
import { loadMessages } from "@/i18n/messages";
import { env } from "../env";
import type { OutgoingEmail } from "./mailer";

export type EmailTemplate =
  | "verifyEmail"
  | "resetPassword"
  | "existingAccountSignUp"
  | "businessApproved"
  | "businessRejected"
  | "businessSuspended"
  | "productRejected"
  | "newRequest"
  | "requestUpdate"
  | "newQuote"
  | "quoteAccepted"
  | "quoteDeclined"
  | "reservationConfirmed"
  | "reservationCancelled"
  | "reservationReminder"
  | "newMessage"
  | "reviewInvitation";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * Renders a localised transactional email. Parameters are escaped; emails never include private
 * message contents — only references and a link back to the authenticated area.
 */
export async function renderEmail(
  localeInput: string | null | undefined,
  template: EmailTemplate,
  params: Record<string, string>,
  ctaUrl: string,
): Promise<Omit<OutgoingEmail, "to">> {
  const locale: Locale = isLocale(localeInput) ? localeInput : "fr";
  const messages = await loadMessages(locale);
  const translator = createTranslator({ locale, messages: messages as unknown as AbstractIntlMessages });
  // Keys are validated by the dictionary consistency test (tests/unit/i18n.test.ts).
  const t = translator as unknown as (key: string, values?: Record<string, string>) => string;
  const subject = t(`email.${template}.subject`, params);
  const body = t(`email.${template}.body`, params);
  const cta = t(`email.${template}.cta`);
  const footer = t("email.footer");
  const dir = directionOf(locale);
  const safeUrl = ctaUrl.startsWith(env().APP_URL) ? ctaUrl : env().APP_URL;

  const html = `<!doctype html>
<html lang="${locale}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;background:#F6F3EE;font-family:Arial,Helvetica,sans-serif;color:#14231F">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E4DED3;border-radius:8px">
        <tr><td style="padding:20px 28px;border-bottom:3px solid #0F4C45">
          <span style="font-size:20px;font-weight:700;color:#0F4C45">just<span style="color:#D9622B">rent</span>it</span>
        </td></tr>
        <tr><td style="padding:28px;font-size:15px;line-height:1.6;text-align:${dir === "rtl" ? "right" : "left"}">
          <h1 style="font-size:19px;margin:0 0 12px">${escapeHtml(subject)}</h1>
          <p style="margin:0 0 24px">${escapeHtml(body)}</p>
          <a href="${escapeHtml(safeUrl)}" style="display:inline-block;background:#0F4C45;color:#FFFFFF;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:700">${escapeHtml(cta)}</a>
          <p style="margin:24px 0 0;font-size:12px;color:#5C6B66;word-break:break-all">${escapeHtml(safeUrl)}</p>
        </td></tr>
        <tr><td style="padding:16px 28px;font-size:12px;color:#5C6B66;border-top:1px solid #E4DED3">${escapeHtml(footer)}</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
  const text = `${subject}\n\n${body}\n\n${cta}: ${safeUrl}\n\n--\n${footer}`;
  return { subject, html, text };
}
