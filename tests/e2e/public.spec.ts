import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow, LOCALES } from "./support";

const PUBLIC_PATHS = ["", "/search", "/categories", "/how-it-works", "/for-businesses", "/legal/terms", "/auth/sign-in", "/auth/sign-up"];

for (const locale of LOCALES) {
  test.describe(`public pages (${locale})`, () => {
    test("render with the right language, direction and layout", async ({ page }) => {
      for (const p of PUBLIC_PATHS) {
        const res = await page.goto(`/${locale}${p}`);
        expect(res?.status(), `${locale}${p}`).toBe(200);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
        await expect(page.locator("h1").first()).toBeVisible();
        await expectNoHorizontalOverflow(page);
      }
    });

    test("search leads to a product page with a guest call to action", async ({ page }) => {
      await page.goto(`/${locale}/search`);
      const card = page.locator('main a[href*="/products/"]').first();
      await expect(card).toBeVisible();
      await card.click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/products/`));
      await expect(page.locator("h1")).toBeVisible();
      // Guests can browse but must sign in to request; the CTA carries the return path.
      const cta = page.locator('main a[href*="/auth/sign-in?next="]').first();
      await expect(cta).toBeVisible();
      await expectNoHorizontalOverflow(page);
      // Structured data for SEO.
      expect(await page.locator('script[type="application/ld+json"]').count()).toBeGreaterThan(0);
    });
  });
}

test("keyword search filters results", async ({ page }) => {
  await page.goto("/fr/search?q=groupe");
  const cards = page.locator('main a[href*="/products/"]');
  await expect(cards.first()).toBeVisible();
  await page.goto("/fr/search?q=zzzz-introuvable-zzzz");
  await expect(page.locator('main a[href*="/products/"]')).toHaveCount(0);
});

test("private areas redirect guests to sign-in and are not indexable", async ({ page }) => {
  for (const area of ["/fr/account", "/fr/pro", "/fr/admin"]) {
    await page.goto(area);
    await expect(page).toHaveURL(/\/fr\/auth\/sign-in/);
  }
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("unknown pages return 404", async ({ page }) => {
  const res = await page.goto("/fr/cette-page-n-existe-pas");
  expect(res?.status()).toBe(404);
});

test("mobile navigation opens and closes", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile only");
  await page.goto("/fr");
  const open = page.getByRole("button", { name: /menu/i }).first();
  await open.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('a[href="/fr/search"], a[href^="/fr/categories"]').first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
