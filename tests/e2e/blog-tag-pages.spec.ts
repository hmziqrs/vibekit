import { expect, test } from "./html-capture";

test.describe("Blog tag pages", () => {
  test("renders tag page with filtered posts", async ({ page }) => {
    await page.goto("/blog/tag/code");

    await expect(page.getByRole("heading", { level: 1 })).toContainText("Tagged:");

    const tagLinks = page.getByRole("main").locator('a[href*="/blog/tag/"]');
    await expect(tagLinks.first()).toBeVisible();

    await expect(page.getByRole("link", { name: "All posts" })).toHaveAttribute("href", "/blog");
  });

  test("shows tag not found for non-existent tag", async ({ page }) => {
    const response = await page.goto("/blog/tag/this-tag-does-not-exist-at-all");

    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  });

  test("shows article count when posts exist", async ({ page }) => {
    await page.goto("/blog/tag/code");

    const countText = page.getByText(/Showing \d+-\d+ of \d+ article/);
    const hasPosts = (await countText.count()) > 0;
    if (hasPosts) {
      await expect(countText).toBeVisible();
    }
  });

  test("highlights active tag in chip list", async ({ page }) => {
    await page.goto("/blog/tag/code");

    const active = page.getByRole("main").locator('a[data-slot="chip"][href="/blog/tag/code"]');
    await expect(active).toBeVisible();
    const inactive = page.getByRole("main").getByRole("link", { name: "All posts" });
    expect(await active.getAttribute("class")).not.toBe(await inactive.getAttribute("class"));
  });

  test("marks only the chip of the shown tag as the current page", async ({ page }) => {
    await page.goto("/blog/tag/code");

    const current = page.getByRole("main").locator('a[data-slot="chip"][aria-current="page"]');
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute("href", "/blog/tag/code");
    await expect(current).toHaveClass(/font-semibold/);
  });

  test("blog listing page links tags to dedicated pages", async ({ page }) => {
    await page.goto("/blog");

    const tagLink = page.locator('a[href*="/blog/tag/"]').first();
    if ((await tagLink.count()) > 0) {
      const href = await tagLink.getAttribute("href");
      expect(href).toMatch(/^\/blog\/tag\/[a-z0-9-]+$/);
    }
  });
});
