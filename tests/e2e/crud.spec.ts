import { expect, test } from "./html-capture";

import { goToItems } from "./helpers/auth";

test.describe.configure({ mode: "serial" });

test.describe("item CRUD", () => {
  test("create item", async ({ page }) => {
    await goToItems(page);
    await page
      .getByRole("link", { name: /create item/i })
      .first()
      .click();
    await expect(page).toHaveURL("/app/items/new");

    const itemName = `Test Item ${Date.now()}`;
    await page.getByPlaceholder("Item name").fill(itemName);
    await page.getByPlaceholder("Optional description").fill("Created by E2E test");

    await page.getByRole("button", { name: "Create Item" }).click();
    await page.waitForURL("**/app/items", { timeout: 10_000 }).catch(async () => {
      const text = await page.textContent("body");
      throw new Error(`Create item did not redirect. Page content: ${text?.substring(0, 500)}`);
    });

    await page.waitForLoadState("load");
    await page.reload({ waitUntil: "load" });
    await expect(page.getByText(itemName)).toBeVisible({ timeout: 10_000 });
  });

  test("edit item", async ({ page }) => {
    await goToItems(page);
    await page.locator('a[href*="/edit"]').first().click();
    await expect(page).toHaveURL(/\/app\/items\/.*\/edit/);

    const updatedName = `Updated ${Date.now()}`;
    await page.getByPlaceholder("Item name").clear();
    await page.getByPlaceholder("Item name").fill(updatedName);
    await page.getByRole("button", { name: "Save Changes" }).click();

    await page.waitForURL("**/app/items", { timeout: 10_000 });
    await expect(page.getByText(updatedName)).toBeVisible();
  });

  test("archive and restore item", async ({ page }) => {
    await goToItems(page);

    await page.getByRole("button", { exact: true, name: "Archive" }).first().click();

    await page.getByRole("navigation", { name: "Filter by status" }).getByRole("link", { name: "Archived" }).click();

    await page.getByRole("button", { exact: true, name: "Restore" }).first().click();

    await page.getByRole("navigation", { name: "Filter by status" }).getByRole("link", { name: "Active" }).click();
    await expect(page.getByRole("heading", { name: "Items" })).toBeVisible();
  });

  test("delete item", async ({ page }) => {
    await goToItems(page);
    const countBefore = await page.getByRole("button", { exact: true, name: "Archive" }).count();

    await page.getByRole("button", { exact: true, name: "Delete" }).first().click();

    await expect(page.getByText(/are you sure/i)).toBeVisible();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();

    if (countBefore > 1) {
      await expect(page.getByRole("button", { exact: true, name: "Archive" })).toHaveCount(countBefore - 1);
    }
  });
});
