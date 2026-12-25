import { expect, test } from "@playwright/test";
import { casablancaLocal, firstLink, uniqueEmail, waitForMail } from "./support";

/**
 * Full customer journey on real services: sign-up -> e-mail verification (dev-mail outbox) ->
 * sign-in -> booking request on a published demo product -> request visible in the account.
 */
test.describe.configure({ mode: "serial" });

test("customer signs up, verifies e-mail, signs in and sends a booking request", async ({ page, baseURL }) => {
  const email = uniqueEmail("e2e.customer");
  const password = `E2e-${Math.random().toString(36).slice(2)}-pass`;

  // 1. Sign up.
  const since = Date.now() - 1000;
  await page.goto("/en/auth/sign-up");
  await page.locator('input[name="accountType"][value="customer"]').check();
  await page.locator('input[name="name"]').fill("E2E Customer");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="acceptTerms"]').check();
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();

  // 2. Sign-in is refused before verification.
  await page.goto("/en/auth/sign-in");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/auth\/sign-in/);

  // 3. Verify through the e-mailed link.
  const mail = await waitForMail(email, since);
  await page.goto(firstLink(mail, baseURL!));
  await expect(page).toHaveURL(/\/auth\/(verified|sign-in)/);
  // Verification signs the user in; drop the session to exercise the sign-in form below.
  await page.context().clearCookies();

  // 4. Sign in, returning to a product page.
  await page.goto("/en/search?q=groupe");
  await page.locator('main a[href*="/products/"]').first().click();
  await expect(page).toHaveURL(/\/en\/products\//);
  const productUrl = page.url();
  await page.locator('main a[href*="/auth/sign-in?next="]').first().click();
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(productUrl);

  // 5. Booking request for a slot 10-11 days ahead (Morocco time).
  await page.locator('input[name="startsAt"]').fill(casablancaLocal(10, 9));
  await page.locator('input[name="endsAt"]').fill(casablancaLocal(11, 18));
  await page.locator('input[name="quantity"]').fill("1");
  await expect(page.getByText("Available for this period")).toBeVisible();
  await page.locator('textarea[name="message"]').fill("E2E test request, please ignore.");
  await page.getByRole("button", { name: "Send booking request" }).click();
  await expect(page).toHaveURL(/\/en\/account\/requests\/[0-9a-f-]{36}\?created=1/);
  await expect(page.getByText(/R-[A-Z0-9]{8}/).first()).toBeVisible();

  // 6. The request is listed in the customer's account.
  await page.goto("/en/account/requests");
  await expect(page.locator('main a[href*="/account/requests/"]').first()).toBeVisible();
});

test("request detail pages require authentication (cross-account access is covered by integration tests)", async ({ page }) => {
  // Unauthenticated id probing is redirected; authenticated probing of a random id is a 404.
  await page.goto("/en/account/requests/00000000-0000-4000-8000-000000000000");
  await expect(page).toHaveURL(/\/en\/auth\/sign-in/);
});
