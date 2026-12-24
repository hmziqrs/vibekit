import { expect, test } from "./html-capture";

import { loginAsAdmin, login, USER } from "./helpers/auth";

test.describe("public newsletter signup", () => {
  test("newsletter signup form renders on blog listing page", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });
    await expect(page.getByRole("textbox", { name: "Email address" }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Subscribe" }).first()).toBeVisible();
  });

  test("newsletter signup form renders on blog post page", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });
    const firstPost = page.locator("article a, a article").first();
    if (await firstPost.isVisible()) {
      await firstPost.click();
      await page.waitForURL(/\/blog\/.+/);
      await expect(page.getByRole("textbox", { name: "Email address" }).first()).toBeVisible();
    }
  });

  test("newsletter signup form renders in footer", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });
    await expect(
      page.getByRole("region", { name: "Subscribe to the newsletter" }).getByRole("textbox", { name: "Email address" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Subscribe to the newsletter" })).toBeVisible();
  });

  test("submitting empty email shows validation", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });
    const subscribeButton = page.getByRole("button", { name: "Subscribe" }).first();
    await subscribeButton.click();
    const emailInput = page.getByRole("textbox", { name: "Email address" }).first();
    expect(await emailInput.evaluate((input: HTMLInputElement) => input.validity.valueMissing)).toBe(true);
  });

  test("subscribe button is enabled with valid email", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });
    const emailInput = page.getByRole("textbox", { name: "Email address" }).first();
    await emailInput.fill("test@example.com");
    const subscribeButton = page.getByRole("button", { name: "Subscribe" }).first();
    await expect(subscribeButton).toBeEnabled();
  });
});

test.describe("admin newsletter management", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test("admin newsletter page renders with stats", async ({ page }) => {
    await page.goto("/admin/newsletter", { waitUntil: "load" });
    await expect(page.getByRole("heading", { name: "Newsletter" })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: /^Pending/ })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: /^Confirmed/ })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: /^Unsubscribed/ })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: /^Bounced/ })).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible();
  });

  test("stats cards are clickable filters", async ({ page }) => {
    await page.goto("/admin/newsletter", { waitUntil: "load" });
    await page
      .getByRole("main")
      .getByRole("link", { name: /^Pending/ })
      .click();
    await expect(page.getByRole("table")).toBeVisible();
  });

  test("back to blog link navigates correctly", async ({ page }) => {
    await page.goto("/admin/newsletter", { waitUntil: "load" });
    await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Blog" }).click();
    await page.waitForURL("**/admin/blog", { timeout: 10_000 });
    await expect(page).toHaveURL(/\/admin\/blog$/);
  });

  test("subscriber table has correct columns", async ({ page }) => {
    await page.goto("/admin/newsletter", { waitUntil: "load" });
    await expect(page.getByRole("columnheader", { name: "Email" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Name" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Status" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Source" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Subscribed" })).toBeVisible();
  });

  test("delete button opens confirm dialog", async ({ page }) => {
    await page.goto("/admin/newsletter", { waitUntil: "load" });
    const deleteButtons = page.getByRole("button", { name: "Delete" });
    if ((await deleteButtons.count()) > 0) {
      await deleteButtons.first().click();
      await expect(page.getByText("Permanently delete this subscriber?")).toBeVisible();
      await expect(page.getByRole("button", { name: "Delete" }).last()).toBeVisible();
    }
  });

  test("empty state message shows when no subscribers", async ({ page }) => {
    await page.goto("/admin/newsletter", { waitUntil: "load" });
    const rows = page.getByRole("table").locator("tbody tr");
    if ((await rows.count()) === 0) {
      await expect(page.getByText("No subscribers matching this filter")).toBeVisible();
    }
  });
});

test.describe("newsletter auth guards", () => {
  test("unauthenticated user accessing admin newsletter is redirected", async ({ page }) => {
    await page.goto("/admin/newsletter");
    await page.waitForURL(/\/login/, { timeout: 10_000 });
    await expect(page).toHaveURL(/\/login/);
  });

  test("normal user accessing admin newsletter gets 403", async ({ page }) => {
    await login(page, USER);

    await page.goto("/admin/newsletter");
    await expect(page.getByRole("heading", { name: "Admin access required" })).toBeVisible();
  });
});
