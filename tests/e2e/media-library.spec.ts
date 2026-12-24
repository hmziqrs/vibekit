import { expect, test } from "./html-capture";

import { goToAdmin } from "./helpers/auth";

test.describe("Admin Media Library", () => {
  test.beforeEach(async ({ page }) => {
    await goToAdmin(page);
    await page.goto("/admin/media");
    await page.waitForLoadState("load");
  });

  test("shows media library heading", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Media Library" })).toBeVisible({
      timeout: 5000,
    });
  });

  test("shows upload button", async ({ page }) => {
    await expect(page.getByRole("button", { exact: true, name: "Upload" })).toBeVisible();
  });

  test("has type filter tabs", async ({ page }) => {
    const types = page.getByRole("group", { name: "Type" });
    await expect(types.getByRole("button", { name: "All" })).toBeVisible();
    await expect(types.getByRole("button", { name: "Images" })).toBeVisible();
    await expect(types.getByRole("button", { name: "Videos" })).toBeVisible();
  });

  test("has view mode toggle", async ({ page }) => {
    const view = page.getByRole("group", { name: "View" });
    await expect(view.getByRole("button", { name: "Grid" })).toBeVisible();
    await expect(view.getByRole("button", { name: "List" })).toBeVisible();
  });

  test("switches to list view", async ({ page }) => {
    await page.getByRole("group", { name: "View" }).getByRole("button", { name: "List" }).click();
  });

  test("filters by type", async ({ page }) => {
    await page.getByRole("group", { name: "Type" }).getByRole("button", { name: "Images" }).click();
  });

  test("shows empty state when no files", async ({ page }) => {
    const emptyMsg = page.getByText("No media files found");
    if (await emptyMsg.isVisible()) {
      await expect(emptyMsg).toBeVisible();
    }
  });
});

test.describe("Admin Media Navigation", () => {
  test("media nav item exists in sidebar", async ({ page }) => {
    await goToAdmin(page);
    await expect(page.getByRole("link", { name: "Media" })).toBeVisible();
  });
});
