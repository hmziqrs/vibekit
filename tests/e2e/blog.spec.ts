import { expect, test } from "./html-capture";

import { loginAsAdmin, login, USER } from "./helpers/auth";
import { fillPastOnePage } from "./helpers/content";

test.describe("public blog", () => {
  test("blog index renders with search bar and articles", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });
    await expect(page.getByRole("heading", { name: "Blog" })).toBeVisible();
    await expect(page.getByRole("searchbox", { name: "Search articles" })).toBeVisible();
    await expect(page.getByRole("button", { exact: true, name: "Search" })).toBeVisible();
    await expect(page.getByText(/Showing \d+-\d+ of \d+ article/)).toBeVisible();
  });

  test("search form submits query parameter", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });
    await page.getByRole("searchbox", { name: "Search articles" }).fill("Lifecycle");
    await page.getByRole("button", { exact: true, name: "Search" }).click();
    await page.waitForURL(/q=/);
    await expect(page).toHaveURL(/q=Lifecycle/);
    await expect(page.getByRole("heading", { name: "Blog" })).toBeVisible();
  });

  test("search clear button removes filter", async ({ page }) => {
    await page.goto("/blog?q=Lifecycle", { waitUntil: "load" });
    const clearBtn = page.getByRole("link", { name: "Clear search filter" });
    await clearBtn.click();
    await page.waitForURL(/\/blog$/);
    await expect(page).toHaveURL(/\/blog$/);
  });

  test("clicking post navigates to detail page", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });
    const firstPost = page.locator("article").first();
    const postTitle = await firstPost.locator("h2").textContent();
    await firstPost.getByRole("link", { name: "Read the post" }).click();
    await expect(page).toHaveURL(/\/blog\/.+/);
    if (postTitle) {
      await expect(page.getByRole("heading", { name: postTitle })).toBeVisible();
    }
    await expect(page.locator("article time")).toBeVisible();
  });

  test("blog post detail has SEO title", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });
    const firstPost = page.locator("article a, a article").first();
    await firstPost.click();
    await expect(page).toHaveURL(/\/blog\/.+/);
    const title = await page.title();
    expect(title).toContain("Vibekit");
  });

  test("blog pagination shows page 2", async ({ page }) => {
    await page.goto("/blog?page=2", { waitUntil: "load" });
    await expect(page.getByRole("heading", { name: "Blog" })).toBeVisible();
  });

  test("unauthenticated users see Log in nav link", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });
    await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();
  });
});

test.describe("blog auth guards", () => {
  test("unauthenticated user accessing admin blog is redirected to login", async ({ page }) => {
    await page.goto("/admin/blog");
    await page.waitForURL(/\/login/, { timeout: 10_000 });
    await expect(page).toHaveURL(/\/login/);
    await expect(page).toHaveURL(/next=%2Fadmin%2Fblog/);
  });

  test("normal user accessing admin blog gets 403", async ({ page }) => {
    await login(page, USER);

    await page.goto("/admin/blog");
    await expect(page.getByRole("heading", { name: "Admin access required" })).toBeVisible();
    await expect(page.getByText("403")).toBeVisible();
  });
});

test.describe("admin blog management", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test("blog list renders with data table", async ({ page }) => {
    await page.goto("/admin/blog", { waitUntil: "load" });
    await expect(page.getByRole("heading", { name: /blog posts/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /new post/i })).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible();
  });

  test("filter tabs work", async ({ page }) => {
    await page.goto("/admin/blog", { waitUntil: "load" });

    const filterTabs = page.getByRole("group", { name: "Status" });
    await expect(filterTabs.getByRole("button", { name: "All" })).toBeVisible();
    await filterTabs.getByRole("button", { name: "Published" }).click();
    await expect(page.getByRole("table")).toBeVisible();

    await filterTabs.getByRole("button", { name: "Draft" }).click();
    await expect(page.getByRole("table")).toBeVisible();

    await filterTabs.getByRole("button", { name: "Archived" }).click();
    await expect(page.getByRole("table")).toBeVisible();
  });

  test("search input filters posts", async ({ page }) => {
    await page.goto("/admin/blog", { waitUntil: "load" });
    const searchInput = page.getByPlaceholder("Search posts...");
    await expect(searchInput).toBeVisible();
    await searchInput.fill("Lifecycle");
    await expect(page.getByRole("table")).toBeVisible();
  });

  test("sort by column header", async ({ page }) => {
    await page.goto("/admin/blog", { waitUntil: "load" });
    await page.getByRole("columnheader", { name: "Title" }).getByRole("button").click();
    await expect(page.getByRole("table")).toBeVisible();
  });

  test("pagination shows counts", async ({ page }) => {
    const ids = await fillPastOnePage(page.request);
    await page.goto("/admin/blog", { waitUntil: "load" });
    await expect(page.getByText(/1–20 of \d+/)).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Pages" })).toBeVisible();
    const removed = await page.request.post("/api/blog/bulk-delete", { data: { ids } });
    expect(removed.status()).toBe(200);
  });

  test("bulk selection and actions", async ({ page }) => {
    await page.goto("/admin/blog", { waitUntil: "load" });
    const firstCheckbox = page.getByRole("checkbox").nth(1);
    await firstCheckbox.click();
    await expect(page.getByText(/\d+ selected/)).toBeVisible();
    const actionBar = page.getByRole("toolbar", { name: "Actions for the selected rows" });
    await expect(actionBar.getByText(/delete/i)).toBeVisible();
    await expect(actionBar.getByText(/archive/i)).toBeVisible();
    await actionBar.getByRole("button", { name: "Clear selection" }).click();
  });

  test("edit page renders with Preview button", async ({ page }) => {
    await page.goto("/admin/blog", { waitUntil: "load" });
    const editLink = page.getByRole("link", { name: "Edit" }).first();
    await editLink.click();
    await page.waitForURL(/\/admin\/blog\/.*\/edit/, { timeout: 10_000 });
    await expect(page.getByRole("heading", { name: "Edit Post" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Preview" })).toBeVisible();
    const previewHref = await page.getByRole("link", { name: "Preview" }).getAttribute("href");
    expect(previewHref).toMatch(/\/admin\/blog\/.*\/preview/);
  });

  test("preview page renders with banner and content", async ({ page }) => {
    await page.goto("/admin/blog", { waitUntil: "load" });
    const filterTabs = page.getByRole("group", { name: "Status" });
    await filterTabs.getByRole("button", { name: "Published" }).click();
    const editLink = page.getByRole("link", { name: "Edit" }).first();
    await editLink.click();
    await page.waitForURL(/\/admin\/blog\/.*\/edit/, { timeout: 10_000 });

    const editUrl = page.url();
    const postId = editUrl.match(/\/admin\/blog\/(.*)\/edit/)?.[1];
    await page.goto(`/admin/blog/${postId}/preview`, { waitUntil: "load" });

    await expect(page.getByText("Preview Mode")).toBeVisible();
    await expect(page.getByText("This post has not been published yet.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to Edit" })).toBeVisible();
  });

  test("new post page renders form", async ({ page }) => {
    await page.goto("/admin/blog/new", { waitUntil: "load" });
    await expect(page.getByLabel("Title")).toBeVisible();
    await expect(page.getByLabel("Slug")).toBeVisible();
    await expect(page.getByRole("button", { name: /save draft/i })).toBeVisible();
  });
});
