import { test, expect } from "@playwright/test";

test.describe("Purchase order print", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
    await page.fill('input[type="email"]', process.env.TEST_ADMIN_EMAIL || "admin@addbell.com");
    await page.fill('input[type="password"]', process.env.TEST_ADMIN_PASSWORD || "test123");
    await page.click('button:has-text("Sign In"), button:has-text("Login"), button[type="submit"]');
    await page.waitForURL(/\/dashboard|\/purchase-order/i, { timeout: 20000 });
  });

  test("prints the current version with the PO number and vendor as the file name", async ({ page }) => {
    await page.goto("/purchase-order");
    const view = page.getByRole("link", { name: "View" }).first();
    await view.waitFor({ timeout: 10000 }).catch(() => undefined);
    test.skip((await view.count()) === 0, "No saved purchase order to print");
    await view.click();

    await page.getByRole("button", { name: "Print or save PDF" }).click();
    const frame = page.frameLocator("iframe").last();
    await expect(frame.getByText(/This document is not valid for claim of input tax/i)).toBeVisible({ timeout: 5000 });
    await expect
      .poll(() => page.evaluate(() => [...document.querySelectorAll("iframe")].at(-1)?.contentDocument?.title ?? ""))
      .toMatch(/^ADDPO-.+ - .+/);
  });
});
