import { expect, test } from "./html-capture";

test.describe("API Documentation", () => {
  test("docs page loads with title", async ({ page }) => {
    await page.goto("/docs");
    await page.waitForLoadState("load");
    await expect(page.getByText("API Documentation")).toBeVisible({ timeout: 30_000 });
  });

  test("overview tab shows quick start steps", async ({ page }) => {
    await page.goto("/docs");
    await page.waitForLoadState("load");
    await expect(page.getByText("Quick Start")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Create an API Key")).toBeVisible();
    await expect(page.getByText("Make Your First Request")).toBeVisible();
    await expect(page.getByText("Explore the API")).toBeVisible();
  });

  test("overview shows curl code example", async ({ page }) => {
    await page.goto("/docs");
    await page.waitForLoadState("load");
    await expect(page.getByText("/api/items").first()).toBeVisible({ timeout: 30_000 });
  });

  test("language selector switches code examples", async ({ page }) => {
    await page.goto("/docs");
    await page.waitForLoadState("load");
    await page.getByRole("tab", { name: "python" }).click();
    await expect(page.getByText("import requests")).toBeVisible({ timeout: 15_000 });
  });

  test("authentication tab content visible after click", async ({ page }) => {
    await page.goto("/docs");
    await page.waitForLoadState("load");
    await page.getByRole("tab", { name: "authentication" }).click();
    await expect(page.getByText("Session Cookies")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Webhook Signature Verification")).toBeVisible();
  });

  test("authentication tab shows API key scopes", async ({ page }) => {
    await page.goto("/docs");
    await page.waitForLoadState("load");
    await page.getByRole("tab", { name: "authentication" }).click();
    await expect(page.getByText("Session Cookies")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Available Scopes")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('code:text-is("read:items")').first()).toBeVisible();
    await expect(page.locator('code:text-is("write:items")').first()).toBeVisible();
  });

  test("reference tab shows heading and spec link", async ({ page }) => {
    await page.goto("/docs");
    await page.waitForLoadState("load");
    await page.getByRole("tab", { name: "reference" }).click();
    await expect(page.getByRole("heading", { name: "API Reference" })).toBeVisible({
      timeout: 15_000,
    });
    const link = page.locator('a[href="/openapi.yaml"]');
    await expect(link).toBeVisible();
  });

  test("openapi.yaml is accessible and valid", async ({ page }) => {
    const response = await page.goto("/openapi.yaml");
    expect(response?.ok()).toBeTruthy();
    const text = await response?.text();
    expect(text).toContain("openapi: 3.1.0");
    expect(text).toContain("Vibekit API");
    expect(text).toContain("paths:");
  });

  test("sidebar shows base URL and rate limits", async ({ page }) => {
    await page.goto("/docs");
    await page.waitForLoadState("load");
    await expect(page.getByText("Base URL")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Rate Limits")).toBeVisible();
    await expect(page.getByText("10 requests per minute").first()).toBeVisible();
  });

  test("sidebar shows error format section", async ({ page }) => {
    await page.goto("/docs");
    await page.waitForLoadState("load");
    await expect(page.getByText("Error Format")).toBeVisible({ timeout: 30_000 });
  });

  test("Get API Key CTA link exists", async ({ page }) => {
    await page.goto("/docs");
    await page.waitForLoadState("load");
    const link = page.getByRole("link", { name: "Get API Key" });
    await expect(link).toBeVisible({ timeout: 30_000 });
  });

  test("Response Format section visible", async ({ page }) => {
    await page.goto("/docs");
    await page.waitForLoadState("load");
    await expect(page.getByText("Response Format")).toBeVisible({ timeout: 30_000 });
  });

  test("tab navigation works between all tabs", async ({ page }) => {
    await page.goto("/docs");
    await page.waitForLoadState("load");

    await expect(page.getByText("Quick Start")).toBeVisible({ timeout: 30_000 });

    await page.getByRole("tab", { name: "authentication" }).click();
    await expect(page.getByText("Session Cookies")).toBeVisible({ timeout: 15_000 });

    await page.getByRole("tab", { name: "overview" }).click();
    await expect(page.getByText("Quick Start")).toBeVisible();
  });
});
