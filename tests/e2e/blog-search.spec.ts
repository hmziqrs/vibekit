import { expect, test } from "./html-capture";

import { loginAsAdmin } from "./helpers/auth";

test.describe("blog content search", () => {
  test("admin blog search finds posts by content body", async ({ page }) => {
    await loginAsAdmin(page);

    await page.goto("/admin/blog");
    await page.waitForSelector("table");

    const searchInput = page.getByPlaceholder("Search posts...");
    await searchInput.fill("image");

    const rows = page.locator("table tbody tr");
    const count = await rows.count();
    expect(count).toBeGreaterThan(0);

    const dragReorderRow = page.getByText("Drag Reorder Test");
    await expect(dragReorderRow).toBeVisible();
  });

  test("admin blog search returns empty for non-matching query", async ({ page }) => {
    await loginAsAdmin(page);

    await page.goto("/admin/blog");
    await page.waitForSelector("table");

    const searchInput = page.getByPlaceholder("Search posts...");
    await searchInput.fill("zzznonexistentquery99999");

    const rows = page.locator("table tbody tr");
    await expect.poll(() => rows.count()).toBeLessThanOrEqual(1);
  });

  test("public blog search finds published posts by content", async ({ page }) => {
    await page.goto("/blog?q=highlight");
    await page.waitForSelector("article");

    const postTitle = page.getByText("Code Highlighting Test");
    await expect(postTitle).toBeVisible();

    const countText = page.getByText(/Showing.*article/);
    await expect(countText).toBeVisible();
  });

  test("public blog search excludes draft posts", async ({ page }) => {
    await page.goto("/blog?q=reorder");

    const noResults = page.getByText("No articles match");
    await expect(noResults).toBeVisible();
  });

  test("admin blog search clears and shows all posts", async ({ page }) => {
    await loginAsAdmin(page);

    await page.goto("/admin/blog");
    await page.waitForSelector("table");

    const searchInput = page.getByPlaceholder("Search posts...");
    await searchInput.fill("image");

    await searchInput.clear();

    const rows = page.locator("table tbody tr");
    const count = await rows.count();
    expect(count).toBeGreaterThan(3);
  });
});
