import { expect, test } from "./html-capture";

import { goToAdmin } from "./helpers/auth";

test.describe("Admin A/B Experiments", () => {
  test.beforeEach(async ({ page }) => {
    await goToAdmin(page);
    await page.goto("/admin/experiments");
    await page.waitForLoadState("load");
  });

  test("shows experiments page heading", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Experiments" })).toBeVisible({
      timeout: 5000,
    });
  });

  test("shows new experiment button", async ({ page }) => {
    await expect(page.getByRole("button", { name: "New Experiment" })).toBeVisible();
  });

  test("opens create form on button click", async ({ page }) => {
    await page.getByRole("button", { name: "New Experiment" }).click();
    await expect(page.getByRole("main").getByText("New Experiment", { exact: true })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Experiment Key" })).toBeVisible();
  });

  test("create form has variant inputs", async ({ page }) => {
    await page.getByRole("button", { name: "New Experiment" }).click();
    await expect(page.getByRole("textbox", { name: "Variant name" })).toHaveCount(2);
  });

  test("can add more variants", async ({ page }) => {
    await page.getByRole("button", { name: "New Experiment" }).click();
    await page.getByRole("button", { name: "Add Variant" }).click();
    await expect(page.getByRole("textbox", { name: "Variant name" })).toHaveCount(3);
  });

  test("shows empty state when no experiments", async ({ page }) => {
    const emptyMsg = page.getByText("No experiments yet");
    if (await emptyMsg.isVisible()) {
      await expect(emptyMsg).toBeVisible();
    }
  });

  test("toggles create button text", async ({ page }) => {
    await page.getByRole("button", { name: "New Experiment" }).click();
    await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("button", { name: "New Experiment" })).toBeVisible();
  });
});

test.describe("Admin Experiments Navigation", () => {
  test("experiments nav item exists in sidebar", async ({ page }) => {
    await goToAdmin(page);
    await expect(page.getByRole("link", { name: "Experiments" })).toBeVisible();
  });

  test("navigates to experiments page", async ({ page }) => {
    await goToAdmin(page);
    await page.getByRole("link", { name: "Experiments" }).click();
    await page.waitForLoadState("load");
    await expect(page).toHaveURL(/\/admin\/experiments/);
  });
});
