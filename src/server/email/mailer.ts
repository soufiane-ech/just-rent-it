import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../env";
import { logger } from "../logger";

export type OutgoingEmail = { to: string; subject: string; text: string; html: string };

let transporter: Transporter | null | undefined;

function getTransporter(): Transporter | null {
  if (transporter !== undefined) return transporter;
  const e = env();
  transporter = e.SMTP_HOST
    ? nodemailer.createTransport({
        host: e.SMTP_HOST,
        port: e.SMTP_PORT,
        secure: e.SMTP_SECURE,
        auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASSWORD } : undefined,
      })
    : null;
  return transporter;
}

/**
 * Sends a transactional email. Without SMTP configuration (development only — production
 * refuses to boot without SMTP, see env.ts) the message is written to storage/dev-mail.
 * Errors are logged without the message body (which may contain tokens).
 */
export async function sendEmail(mail: OutgoingEmail): Promise<void> {
  const t = getTransporter();
  if (!t) {
    const dir = path.resolve(env().STORAGE_LOCAL_DIR, "dev-mail");
    await fs.mkdir(dir, { recursive: true });
    const file = path.join(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`);
    await fs.writeFile(file, JSON.stringify({ ...mail, sentAt: new Date().toISOString() }, null, 2), "utf8");
    logger.info("email.dev_outbox", { to: mail.to, subject: mail.subject, file });
    return;
  }
  try {
    await t.sendMail({ from: env().EMAIL_FROM, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html });
  } catch (err) {
    logger.error("email.send_failed", { subject: mail.subject, error: err instanceof Error ? err.message : "unknown" });
    throw err;
  }
}
