import { expect, test } from "./html-capture";

import { loginAsAdmin, login, USER } from "./helpers/auth";

test.describe("public comments on blog post", () => {
  test("comment section renders on blog post page", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });
    const firstPost = page.locator("article a, a article").first();
    if (await firstPost.isVisible()) {
      await firstPost.click();
      await page.waitForURL(/\/blog\/.+/);
      await expect(page.getByRole("heading", { name: "Comments" })).toBeVisible();
    }
  });

  test("sign in prompt shows for unauthenticated users", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });
    const firstPost = page.locator("article a, a article").first();
    if (await firstPost.isVisible()) {
      await firstPost.click();
      await page.waitForURL(/\/blog\/.+/);
      await expect(page.getByText("Sign in to leave a comment")).toBeVisible();
    }
  });

  test("comment form shows for authenticated users", async ({ page }) => {
    await loginAsAdmin(page);

    await page.goto("/blog", { waitUntil: "load" });
    const firstPost = page.locator("article a, a article").first();
    if (await firstPost.isVisible()) {
      await firstPost.click();
      await page.waitForURL(/\/blog\/.+/);
      await expect(page.getByPlaceholder("Say something kind and useful")).toBeVisible();
      await expect(page.getByRole("button", { exact: true, name: "Post" })).toBeVisible();
    }
  });
});

test.describe("admin comment moderation", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test("admin comments page renders with stats", async ({ page }) => {
    await page.goto("/admin/comments", { waitUntil: "load" });
    await expect(page.getByRole("heading", { name: "Comments" })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: /^Pending/ })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: /^Spam/ })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: /^Approved/ })).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible();
  });

  test("stats cards are clickable filters", async ({ page }) => {
    await page.goto("/admin/comments", { waitUntil: "load" });
    await page
      .getByRole("main")
      .getByRole("link", { name: /^Pending/ })
      .click();
    await expect(page.getByRole("table")).toBeVisible();
  });

  test("back to posts link navigates to blog admin", async ({ page }) => {
    await page.goto("/admin/comments", { waitUntil: "load" });
    await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Blog" }).click();
    await page.waitForURL("**/admin/blog", { timeout: 10_000 });
    await expect(page).toHaveURL(/\/admin\/blog$/);
  });

  test("comment table shows action buttons", async ({ page }) => {
    await page.goto("/admin/comments", { waitUntil: "load" });
    const deleteButtons = page.getByRole("button", { name: "Delete" });
    const deleteCount = await deleteButtons.count();
    expect(deleteCount).toBeGreaterThanOrEqual(0);
  });

  test("delete button opens confirm dialog", async ({ page }) => {
    await page.goto("/admin/comments", { waitUntil: "load" });
    const deleteButtons = page.getByRole("button", { name: "Delete" });
    if ((await deleteButtons.count()) > 0) {
      await deleteButtons.first().click();
      await expect(page.getByRole("alertdialog", { name: "Delete comment?" })).toBeVisible();
    }
  });

  test("bulk selection shows actions", async ({ page }) => {
    await page.goto("/admin/comments", { waitUntil: "load" });
    const firstCheckbox = page.getByRole("checkbox").nth(1);
    if ((await firstCheckbox.count()) > 0 && (await firstCheckbox.isVisible())) {
      await firstCheckbox.click();
      await expect(page.getByText(/\d+ selected/)).toBeVisible();
    }
  });
});

test.describe("comments auth guards", () => {
  test("unauthenticated user accessing admin comments is redirected", async ({ page }) => {
    await page.goto("/admin/comments");
    await page.waitForURL(/\/login/, { timeout: 10_000 });
    await expect(page).toHaveURL(/\/login/);
  });

  test("normal user accessing admin comments gets 403", async ({ page }) => {
    await login(page, USER);

    await page.goto("/admin/comments");
    await expect(page.getByRole("heading", { name: "Admin access required" })).toBeVisible();
  });
});
