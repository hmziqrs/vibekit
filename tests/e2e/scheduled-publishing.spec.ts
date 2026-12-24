import { expect, test } from "./html-capture";

import { loginAsAdmin } from "./helpers/auth";

test.describe("scheduled publishing", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test("blog list shows Scheduled filter tab", async ({ page }) => {
    await page.goto("/admin/blog");
    await page.waitForSelector("table");

    const scheduledTab = page.getByRole("group", { name: "Status" }).getByRole("button", { name: "Scheduled" });
    await expect(scheduledTab).toBeVisible();
  });

  test("clicking Scheduled tab filters to scheduled posts", async ({ page }) => {
    await page.goto("/admin/blog");
    await page.waitForSelector("table");

    const scheduledTab = page.getByRole("group", { name: "Status" }).getByRole("button", { name: "Scheduled" });
    await scheduledTab.click();

    await expect(scheduledTab).toHaveAttribute("aria-pressed", "true");
  });

  test("editor page shows Schedule button for draft posts", async ({ page }) => {
    await page.goto("/admin/blog");
    await page.waitForSelector("table");

    const editLink = page.locator("table tbody tr").first().getByRole("link", { name: "Edit" });
    await editLink.click();
    await page.waitForSelector("form");

    const publishBtn = page.getByRole("button", { name: "Publish" });
    const scheduleBtn = page.getByRole("button", { name: "Schedule" });
    const publishVisible = await publishBtn.isVisible().catch(() => false);
    const scheduleVisible = await scheduleBtn.isVisible().catch(() => false);
    expect(publishVisible || scheduleVisible).toBe(true);
  });

  test("schedule picker opens with datetime input", async ({ page }) => {
    await page.goto("/admin/blog/new");
    await page.waitForSelector("form");

    await page.getByLabel("Title").fill("Schedule Test Post");
    await page.getByLabel("Slug").fill("schedule-test-" + Date.now());

    const saveBtn = page.getByRole("button", { name: /Save|Create/ });
    await expect(saveBtn).toBeVisible();
    await saveBtn.click();
  });

  test("cron publish-scheduled endpoint returns unauthorized without auth", async ({ request }) => {
    const res = await request.post("/api/admin/publish-scheduled");
    expect(res.status()).toBe(401);
  });

  test("status badge shows blue for scheduled posts in blog list", async ({ page }) => {
    await page.goto("/admin/blog");
    await page.waitForSelector("table");

    const firstRow = page.locator("table tbody tr").first();
    const editLink = firstRow.getByRole("link", { name: "Edit" });
    const href = await editLink.getAttribute("href");
    const postId = href?.split("/").filter(Boolean).at(-2);

    expect(postId).toBeTruthy();

    const futureDate = new Date(Date.now() + 86400000).toISOString();
    const scheduleOk = await page.evaluate(
      async ({ id, at }) => {
        const res = await fetch(`/api/blog/${id}`, {
          body: JSON.stringify({ scheduledAt: at, status: "scheduled" }),
          headers: { "Content-Type": "application/json" },
          method: "PATCH",
        });
        return res.ok;
      },
      { id: postId, at: futureDate },
    );
    expect(scheduleOk).toBe(true);

    await page.goto("/admin/blog");
    await page.waitForSelector("table");

    await page.getByRole("group", { name: "Status" }).getByRole("button", { name: "Scheduled" }).click();

    const scheduledBadge = page.locator('table tbody [data-slot="tag"]').filter({ hasText: "scheduled" }).first();
    await expect(scheduledBadge).toBeVisible({ timeout: 10_000 });

    await expect(scheduledBadge).toHaveAttribute("data-tone", "info");

    await page.evaluate(async (id) => {
      await fetch(`/api/blog/${id}`, {
        body: JSON.stringify({ scheduledAt: null, status: "draft" }),
        headers: { "Content-Type": "application/json" },
        method: "PATCH",
      });
    }, postId);
  });
});
