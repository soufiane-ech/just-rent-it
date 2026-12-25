import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

export const LOCALES = ["fr", "ar", "en"] as const;

const MAIL_DIR = path.resolve(process.env.E2E_MAIL_DIR ?? "storage/dev-mail");

type DevMail = { to: string; subject: string; text: string; html: string; sentAt: string };

/** Waits for the newest dev-mail message sent to `to` after `since` and returns it. */
export async function waitForMail(to: string, since: number, timeoutMs = 15_000): Promise<DevMail> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const files = (await readdir(MAIL_DIR).catch(() => [] as string[])).filter((f) => f.endsWith(".json")).sort().reverse();
    for (const file of files) {
      const mail = JSON.parse(await readFile(path.join(MAIL_DIR, file), "utf8")) as DevMail;
      if (mail.to.toLowerCase() === to.toLowerCase() && Date.parse(mail.sentAt) >= since) return mail;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`No dev-mail for ${to} in ${MAIL_DIR} (is JRI_ALLOW_DEV_MAIL=true on the server?)`);
}

/** First link of a message, re-targeted at the server under test. */
export function firstLink(mail: DevMail, baseURL: string): string {
  const match = mail.text.match(/https?:\/\/\S+/);
  if (!match) throw new Error(`No link in mail "${mail.subject}"`);
  const url = new URL(match[0]);
  const base = new URL(baseURL);
  url.protocol = base.protocol;
  url.host = base.host;
  return url.toString();
}

/** The page must not scroll horizontally (common RTL / mobile layout regression). */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "horizontal overflow in px").toBeLessThanOrEqual(1);
}

/** `YYYY-MM-DDTHH:mm` in Africa/Casablanca, `days` from now at `hour`:00. */
export function casablancaLocal(days: number, hour: number): string {
  const d = new Date(Date.now() + days * 86_400_000);
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return `${ymd}T${String(hour).padStart(2, "0")}:00`;
}

export function uniqueEmail(prefix: string): string {
  return `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}@example.com`;
}
