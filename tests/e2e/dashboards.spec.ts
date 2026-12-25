import { createHmac } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { expectNoHorizontalOverflow } from "./support";

/**
 * Renders every page of the three signed-in areas (customer, business, admin) on the seeded demo
 * accounts, on desktop and mobile. Requires (see docs/TESTING.md):
 *   - `SEED_DEMO_PASSWORD=<pw> npm run db:seed:dev` and E2E_DEMO_PASSWORD=<pw>
 *   - `npm run admin:grant -- youssef.demo@example.com` (or E2E_ADMIN_EMAIL)
 * The admin's TOTP secret, created through the real enrolment UI on first run, is kept in
 * storage/e2e/admin-totp.json (git-ignored local runtime data) for later runs.
 */
const PASSWORD = process.env.E2E_DEMO_PASSWORD ?? "";
const CUSTOMER = process.env.E2E_CUSTOMER_EMAIL ?? "salma.demo@example.com";
const OWNER = process.env.E2E_OWNER_EMAIL ?? "karim.demo@example.com";
const ADMIN = process.env.E2E_ADMIN_EMAIL ?? "youssef.demo@example.com";
const TOTP_FILE = path.resolve("storage/e2e/admin-totp.json");

test.skip(!PASSWORD, "E2E_DEMO_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

// ---------------------------------------------------------------- helpers

/** RFC 6238 TOTP (SHA-1, 30 s, 6 digits) from a base32 secret. */
function totp(secret: string, at = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const h = createHmac("sha1", key).update(counter).digest();
  const o = h[h.length - 1]! & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

async function signIn(page: Page, email: string, next?: string) {
  await page.goto(`/en/auth/sign-in${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.endsWith("/auth/sign-in"));
}

/** Loads a page and checks it rendered (no error boundary, a heading, no horizontal scroll). */
async function expectRenders(page: Page, url: string) {
  const res = await page.goto(url);
  expect(res?.status(), url).toBeLessThan(400);
  await expect(page.getByRole("heading", { name: "Something went wrong" }), url).toHaveCount(0);
  await expect(page.locator("main h1, h1").first(), url).toBeVisible();
  await expectNoHorizontalOverflow(page);
}

/** First detail link of a list page matching `/<base>/<uuid>`, or null when the list is empty. */
async function firstDetail(page: Page, listUrl: string, base: string): Promise<string | null> {
  await page.goto(listUrl);
  const href = await page
    .locator(`main a[href*="${base}/"]`)
    .evaluateAll((as, b) => as.map((a) => a.getAttribute("href") ?? "").find((h) => new RegExp(`${b}/[0-9a-f-]{36}`).test(h)) ?? null, base);
  return href;
}

async function visitAll(page: Page, pages: string[], details: [list: string, base: string][]) {
  for (const p of pages) await expectRenders(page, p);
  for (const [list, base] of details) {
    const href = await firstDetail(page, list, base);
    expect(href, `a detail link on ${list}`).not.toBeNull();
    await expectRenders(page, href!);
  }
}

// ---------------------------------------------------------------- tests

test("customer area: every page renders", async ({ page }) => {
  await signIn(page, CUSTOMER);
  await visitAll(
    page,
    ["/en/account", "/en/account/requests", "/en/account/reservations", "/en/account/messages", "/en/account/favorites", "/en/account/notifications", "/en/account/security", "/en/account/delete", "/ar/account", "/fr/account/requests"],
    [
      ["/en/account/requests", "/account/requests"],
      ["/en/account/reservations", "/account/reservations"],
      ["/en/account/messages", "/account/messages"],
    ],
  );
  // The customer is not a business member and not an admin.
  await page.goto("/en/pro");
  await expect(page).toHaveURL(/\/en\/pro\/onboarding|\/en\/account/);
  const res = await page.goto("/en/admin");
  expect(res?.status()).toBe(404);
});

test("business area: every page renders", async ({ page }) => {
  await signIn(page, OWNER);
  await visitAll(
    page,
    ["/en/pro", "/en/pro/requests", "/en/pro/reservations", "/en/pro/calendar", "/en/pro/products", "/en/pro/products/new", "/en/pro/messages", "/en/pro/reviews", "/en/pro/analytics", "/en/pro/profile", "/en/pro/subscription", "/ar/pro", "/fr/pro/calendar"],
    [
      ["/en/pro/requests", "/pro/requests"],
      ["/en/pro/reservations?scope=past", "/pro/reservations"],
      ["/en/pro/products", "/pro/products"],
      ["/en/pro/messages", "/pro/messages"],
    ],
  );
  const res = await page.goto("/en/admin");
  expect(res?.status()).toBe(404);
});

test("admin area: 2FA is enforced, then every page renders", async ({ page }) => {
  await mkdir(path.dirname(TOTP_FILE), { recursive: true });
  const saved = await readFile(TOTP_FILE, "utf8").then((s) => JSON.parse(s) as { email: string; secret: string }).catch(() => null);
  const secret = saved?.email === ADMIN ? saved.secret : null;

  await signIn(page, ADMIN, "/en/admin");
  if (page.url().includes("/auth/two-factor")) {
    expect(secret, "admin already has 2FA but no saved secret: reset the dev DB").not.toBeNull();
    await page.locator('input[name="code"]').fill(totp(secret!));
    await page.getByRole("button", { name: "Verify" }).click();
    await page.waitForURL((u) => !u.pathname.includes("/auth/two-factor"));
  } else {
    // An admin without 2FA is sent to the security page instead of the admin area.
    await page.goto("/en/admin");
    await expect(page).toHaveURL(/\/en\/account\/security\?admin2fa=1/);
    await page.getByRole("textbox", { name: "Confirm with your password" }).fill(PASSWORD);
    await page.getByRole("button", { name: "Turn on two-step verification" }).click();
    const key = (await page.locator("code.font-mono").first().textContent())!.trim();
    await writeFile(TOTP_FILE, JSON.stringify({ email: ADMIN, secret: key }));
    await page.locator('input[name="code"]').fill(totp(key));
    await page.getByRole("button", { name: "Turn on", exact: true }).click();
    // 2FA activation rotates the session; the action redirects with a confirmation.
    await expect(page).toHaveURL(/\/en\/account\/security\?done=twofa-on/);
    await expect(page.getByText("Two-step verification turned on.")).toBeVisible();
  }

  await page.goto("/en/admin");
  await expect(page).toHaveURL(/\/en\/admin$/);
  await visitAll(
    page,
    ["/en/admin", "/en/admin/businesses", "/en/admin/products", "/en/admin/reports", "/en/admin/reviews", "/en/admin/users", "/en/admin/reservations", "/en/admin/categories", "/en/admin/cities", "/en/admin/subscriptions", "/en/admin/audit", "/ar/admin", "/fr/admin/audit"],
    [
      ["/en/admin/businesses?status=all", "/admin/businesses"],
      ["/en/admin/products?status=all", "/admin/products"],
      ["/en/admin/categories", "/admin/categories"],
    ],
  );
});
