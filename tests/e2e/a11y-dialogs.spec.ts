import { expect, test } from "./html-capture";

test.describe("keyboard accessibility - modal dialogs", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => {
      localStorage.removeItem("consent");
      localStorage.removeItem("consent-choices");
    });
    await page.reload();
    await expect(page.getByRole("region", { name: "Cookies" })).toBeVisible();
  });

  test("consent banner has focusable buttons", async ({ page }) => {
    const banner = page.getByRole("region", { name: "Cookies" });
    await expect(banner).toBeVisible();

    const declineButton = banner.getByRole("button", { name: "Only essential" });
    const acceptButton = banner.getByRole("button", { name: "Accept" });

    await expect(declineButton).toBeVisible();
    await expect(acceptButton).toBeVisible();
    await expect(declineButton).toBeEnabled();
    await expect(acceptButton).toBeEnabled();
  });

  test("consent banner has correct ARIA attributes", async ({ page }) => {
    const banner = page.getByRole("region", { name: "Cookies" });
    await expect(banner).toBeVisible();

    await expect(banner).toHaveAttribute("aria-labelledby", /.+/);
    await expect(banner.getByRole("heading", { name: "Cookies" })).toBeVisible();
  });

  test("Escape key does not throw errors", async ({ page }) => {
    const banner = page.getByRole("region", { name: "Cookies" });
    await expect(banner).toBeVisible();

    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await banner.getByRole("button", { name: "Only essential" }).focus();
    await page.keyboard.press("Escape");

    expect(errors).toEqual([]);
    await expect(banner).toBeVisible();
  });
});
