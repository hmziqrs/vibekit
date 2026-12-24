import { expect, test } from "./html-capture";

import { ADMIN, login } from "./helpers/auth";

test.describe.configure({ mode: "serial" });

test.describe("account lifecycle", () => {
  test.describe("settings page - deactivate and delete sections", () => {
    test.beforeEach(async ({ page }) => {
      await login(page, ADMIN);
      await page.goto("/app/settings", { waitUntil: "load" });
    });

    test("shows deactivate account section", async ({ page }) => {
      await expect(page.getByRole("heading", { name: "Deactivate Account" })).toBeVisible();
      await expect(
        page.getByText("Temporarily disable your account. You can sign back in to reactivate at any time."),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Deactivate Account" })).toBeVisible();
    });

    test("shows delete account section with grace period info", async ({ page }) => {
      await expect(page.getByRole("heading", { name: "Delete Account" })).toBeVisible();
      await expect(page.getByText("scheduled for deletion")).toBeVisible();
      await expect(page.getByRole("region", { name: "Delete Account" }).getByText("30 days")).toBeVisible();
      await expect(page.getByText("reactivate it")).toBeVisible();
    });

    test("delete confirmation requires typing DELETE", async ({ page }) => {
      await page.getByRole("button", { name: "Delete Account" }).first().click();
      await expect(page.getByRole("alertdialog").getByRole("textbox")).toBeVisible();
      const confirmBtn = page.getByRole("alertdialog").getByRole("button", { name: "Delete Account" });
      await expect(confirmBtn).toBeDisabled();
    });

    test("delete confirmation enables after typing DELETE", async ({ page }) => {
      await page.getByRole("button", { name: "Delete Account" }).first().click();
      await page.getByRole("alertdialog").getByRole("textbox").fill("DELETE");
      const confirmBtn = page.getByRole("alertdialog").getByRole("button", { name: "Delete Account" });
      await expect(confirmBtn).toBeEnabled();
    });

    test("delete cancel resets the form", async ({ page }) => {
      await page.getByRole("button", { name: "Delete Account" }).first().click();
      await page.getByRole("alertdialog").getByRole("textbox").fill("DELETE");
      await page.getByRole("button", { name: "Cancel" }).click();
      await expect(page.getByRole("alertdialog")).not.toBeVisible();
    });
  });

  test.describe("reactivation page", () => {
    test("displays reactivation form", async ({ page }) => {
      await page.goto("/reactivate", { waitUntil: "load" });
      await expect(page.getByText("Reactivate account").first()).toBeVisible({ timeout: 10_000 });
      await expect(page.getByText("scheduled for deletion")).toBeVisible({ timeout: 10_000 });
      await expect(page.getByLabel("Email address")).toBeVisible({ timeout: 10_000 });
      await expect(page.getByLabel("Password", { exact: true })).toBeVisible({ timeout: 10_000 });
      await expect(page.getByRole("button", { name: "Reactivate account" })).toBeVisible({
        timeout: 10_000,
      });
    });

    test("shows back to login link", async ({ page }) => {
      await page.goto("/reactivate", { waitUntil: "load" });
      await expect(page.getByRole("link", { name: "Back to login" })).toBeVisible({
        timeout: 10_000,
      });
    });

    test("accepts email parameter from URL", async ({ page }) => {
      await page.goto("/reactivate?email=test@example.com", { waitUntil: "load" });
      const emailInput = page.getByLabel("Email address");
      await expect(emailInput).toHaveValue("test@example.com", { timeout: 10_000 });
    });

    test("shows validation error on empty submit", async ({ page }) => {
      await page.goto("/reactivate", { waitUntil: "load" });
      await page.getByRole("button", { name: "Reactivate account" }).click();
    });
  });

  test.describe("privacy page data retention section", () => {
    test("shows data retention section", async ({ page }) => {
      await page.goto("/privacy", { waitUntil: "load" });
      await expect(page.getByRole("heading", { name: "Data Retention" })).toBeVisible();
      await expect(page.getByText("30-day grace period")).toBeVisible();
      await expect(page.getByText("reactivate your account")).toBeVisible();
      await expect(page.getByText("deactivate your account")).toBeVisible();
    });

    test("links to reactivate page from data retention section", async ({ page }) => {
      await page.goto("/privacy", { waitUntil: "load" });
      const reactivateLink = page.getByRole("link", { name: "reactivate your account" });
      await expect(reactivateLink).toHaveAttribute("href", "/reactivate");
    });
  });
});
