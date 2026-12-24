import { expect, test } from "./html-capture";

import { goToAdmin } from "./helpers/auth";

test.describe.configure({ mode: "serial" });

test.describe("admin dashboard", () => {
  test("shows stat cards with counts", async ({ page }) => {
    await goToAdmin(page);
    await expect(page.getByRole("heading", { name: "Admin Dashboard" })).toBeVisible();
    await expect(page.getByRole("main").getByText("Active Users", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("main").getByText("Blog Posts", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("main").getByText("Items", { exact: true }).first()).toBeVisible();
  });
});

test.describe("admin user management", () => {
  test("users list renders with seeded users", async ({ page }) => {
    await goToAdmin(page);
    await page.getByRole("link", { name: "Users" }).first().click();
    await expect(page).toHaveURL("/admin/users");
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible({ timeout: 15_000 });
    await page.getByPlaceholder("Search by email or name").fill("vibekit.local");
    await expect(page.getByRole("table").getByText("admin@vibekit.local")).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole("table").getByText("user@vibekit.local")).toBeVisible();
  });

  test("search filters users by email", async ({ page }) => {
    await goToAdmin(page);
    await page.getByRole("link", { name: "Users" }).first().click();
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible({ timeout: 10_000 });
    await page.getByPlaceholder("Search by email or name").fill("admin@");
    await expect(page.getByRole("table").getByText("admin@vibekit.local")).toBeVisible();
  });

  test("suspend and activate user", async ({ page }) => {
    test.setTimeout(60_000);
    await goToAdmin(page);
    await page.getByRole("link", { name: "Users" }).first().click();
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible({ timeout: 10_000 });

    await page.getByPlaceholder("Search by email or name").fill("user@vibekit.local");
    await expect(page.getByRole("row")).toHaveCount(2);

    const userRow = page.locator('tr, [class*="row"]').filter({ hasText: "user@vibekit.local" }).first();
    await userRow.getByRole("button").last().click();

    await page.getByRole("menuitem", { exact: true, name: "Suspend" }).click();

    await expect(userRow.getByText("suspended", { exact: false })).toBeVisible();

    await userRow.getByRole("button").last().click();
    await page.getByRole("menuitem", { exact: true, name: "Activate" }).click();

    await expect(userRow.getByText("active", { exact: false })).toBeVisible();
  });
});

test.describe("admin blog management", () => {
  test("blog posts list renders with filter tabs", async ({ page }) => {
    await goToAdmin(page);
    await page.locator('[data-slot="sidebar-content"]').getByRole("link", { name: "Blog" }).click();
    await expect(page).toHaveURL("/admin/blog");
    await expect(page.getByRole("heading", { name: /blog posts/i })).toBeVisible();
    await expect(page.getByRole("group", { name: "Status" }).getByRole("button", { name: "All" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Status" }).getByRole("button", { name: "Draft" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Status" }).getByRole("button", { name: "Published" })).toBeVisible();
  });

  test("create and delete blog post", async ({ page }) => {
    test.setTimeout(60_000);
    await goToAdmin(page);
    await page.locator('[data-slot="sidebar-content"]').getByRole("link", { name: "Blog" }).click();
    await page.waitForLoadState("load");

    await page.getByRole("link", { name: /new post/i }).click();
    await expect(page).toHaveURL("/admin/blog/new");

    const postTitle = `Test Post ${Date.now()}`;
    await page.getByLabel("Title").fill(postTitle);
    const editor = page.locator('.tiptap, [contenteditable="true"]').first();
    await editor.click();
    await editor.fill("This is test content for the blog post.");
    await page.getByRole("button", { name: "Save Draft" }).click();

    await page.waitForURL(/\/admin\/blog\/.*\/edit/, { timeout: 10_000 });
    await expect(page.getByRole("heading", { name: "Edit Post" })).toBeVisible();

    await page.goto("/admin/blog");
    await expect(page).toHaveURL("/admin/blog");

    await page.getByRole("group", { name: "Status" }).getByRole("button", { name: "Draft" }).click();
    await expect(page.getByText(postTitle)).toBeVisible();

    await page.getByRole("row", { name: postTitle }).getByRole("button", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("row", { name: postTitle })).not.toBeVisible();
  });
});

test.describe("admin audit log", () => {
  test("audit log renders with action filters", async ({ page }) => {
    await goToAdmin(page);
    await page.getByRole("link", { name: "Audit Log" }).first().click();
    await expect(page).toHaveURL("/admin/audit");
    await expect(page.getByRole("heading", { name: "Audit Log" })).toBeVisible();
    await expect(
      page.getByRole("group", { name: "Action" }).getByRole("button", { name: "All Actions" }),
    ).toBeVisible();
    await expect(page.getByRole("group", { name: "Action" }).getByRole("button", { name: "Create" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Action" }).getByRole("button", { name: "Update" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Action" }).getByRole("button", { name: "Delete" })).toBeVisible();
  });
});
