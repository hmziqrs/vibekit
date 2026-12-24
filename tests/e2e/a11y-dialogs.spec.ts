import { expect, test, type Page } from "./html-capture";

import { ADMIN, login } from "./helpers/auth";

const RECENT_KEY = "vibekit:recent-searches";

const storedSearches = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "[]") as string[], RECENT_KEY);

async function openSearch(page: Page) {
  await page.getByRole("button", { name: "Search..." }).click();
  const dialog = page.getByRole("dialog", { name: "Search results" });
  await expect(dialog).toBeVisible();
  return { dialog, input: dialog.getByRole("combobox") };
}

test.describe("search dialog", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, ADMIN);
  });

  test("moves through labelled results with the arrow keys and gives focus back on Escape", async ({ page }) => {
    const trigger = page.getByRole("button", { name: "Search..." });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Search results" });
    const input = dialog.getByRole("combobox");
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute("aria-expanded", "true");
    await input.fill("Item");

    const options = dialog.getByRole("listbox").getByRole("option");
    await expect(options.filter({ hasText: "My First Item" })).toContainText("Item");
    await expect(options.first()).toHaveAttribute("aria-selected", "true");
    await input.press("ArrowDown");
    await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(input).toHaveAttribute("aria-activedescendant", (await options.nth(1).getAttribute("id")) ?? "");
    await input.press("ArrowUp");
    await expect(options.first()).toHaveAttribute("aria-selected", "true");

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("labels a post as a blog result", async ({ page }) => {
    const { dialog, input } = await openSearch(page);
    await input.fill("Highlighting");

    await expect(dialog.getByRole("option").filter({ hasText: "Code Highlighting Test" })).toContainText("Blog");
  });

  test("opens a result with Enter, remembers the search and runs it again", async ({ page }) => {
    await page.evaluate((key) => localStorage.setItem(key, JSON.stringify(["a1", "b2", "c3", "d4", "e5"])), RECENT_KEY);
    const first = await openSearch(page);
    await expect(first.dialog.getByRole("option")).toHaveCount(5);
    await first.input.fill("My First");
    await expect(first.dialog.getByRole("option").first()).toContainText("My First Item");

    await first.input.press("Enter");

    await page.waitForURL(/\/app\/items\/[^/]+\/edit/);
    expect(await storedSearches(page)).toEqual(["My First", "a1", "b2", "c3", "d4"]);
    const again = await openSearch(page);
    const remembered = again.dialog.getByRole("option").first();
    await expect(remembered).toContainText("My First");
    await expect(remembered).toContainText("Recent");
    await remembered.click();
    await expect(again.input).toHaveValue("My First");
    await expect(again.dialog.getByRole("option").first()).toContainText("My First Item");
  });
});

test.describe("confirm dialog", () => {
  test("is a labelled alert dialog that starts on Cancel, keeps focus and closes on Escape", async ({ page }) => {
    await login(page, ADMIN, "/app/notifications");
    let deletions = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/api/notifications/bulk-delete")) deletions += 1;
    });
    const trigger = page.getByRole("button", { name: "Delete all" });
    await trigger.focus();
    await page.keyboard.press("Enter");

    const dialog = page.getByRole("alertdialog", { name: "Delete all" });
    await expect(dialog).toHaveAccessibleDescription("All of your notifications are deleted.");
    const cancel = dialog.getByRole("button", { name: "Cancel" });
    const confirm = dialog.getByRole("button", { name: "Delete all" });
    await expect(cancel).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(confirm).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(cancel).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(deletions).toBe(0);
  });
});

test.describe("keyboard accessibility - modal dialogs", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => {
      localStorage.removeItem("consent");
      localStorage.removeItem("consent-choices");
    });
    await page.reload();
    await expect(page.getByRole("region", { name: "Cookies" })).toBeVisible();
  });

  test("consent banner has focusable buttons", async ({ page }) => {
    const banner = page.getByRole("region", { name: "Cookies" });
    await expect(banner).toBeVisible();

    const declineButton = banner.getByRole("button", { name: "Only essential" });
    const acceptButton = banner.getByRole("button", { name: "Accept" });

    await expect(declineButton).toBeVisible();
    await expect(acceptButton).toBeVisible();
    await expect(declineButton).toBeEnabled();
    await expect(acceptButton).toBeEnabled();
  });

  test("consent banner has correct ARIA attributes", async ({ page }) => {
    const banner = page.getByRole("region", { name: "Cookies" });
    await expect(banner).toBeVisible();

    await expect(banner).toHaveAttribute("aria-labelledby", /.+/);
    await expect(banner.getByRole("heading", { name: "Cookies" })).toBeVisible();
  });

  test("Escape key does not throw errors", async ({ page }) => {
    const banner = page.getByRole("region", { name: "Cookies" });
    await expect(banner).toBeVisible();

    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await banner.getByRole("button", { name: "Only essential" }).focus();
    await page.keyboard.press("Escape");

    expect(errors).toEqual([]);
    await expect(banner).toBeVisible();
  });
});
