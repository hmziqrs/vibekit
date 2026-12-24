import { expect, test } from "./html-capture";

test.describe("public pages", () => {
  test("homepage loads with hero text", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("The last boilerplate")).toBeVisible();
    await expect(page.getByText("you'll ever need")).toBeVisible();
  });

  test("features page loads", async ({ page }) => {
    await page.goto("/features");
    await expect(page.getByText("Built for serious SvelteKit products")).toBeVisible();
  });

  test("pricing page loads", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.getByRole("heading", { level: 1, name: "Pricing" })).toBeVisible();
    await expect(page.getByRole("heading", { exact: true, name: "Starter" })).toBeVisible();
    await expect(page.getByRole("heading", { exact: true, name: "Pro" })).toBeVisible();
  });

  test("about page loads", async ({ page }) => {
    await page.goto("/about");
    await expect(page.getByRole("heading", { name: "Built for developers who want to ship." })).toBeVisible();
  });

  test("blog index page loads", async ({ page }) => {
    await page.goto("/blog");
    await expect(page.getByRole("heading", { name: "Blog" })).toBeVisible();
  });

  test("navigation links work", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Features" }).click();
    await expect(page).toHaveURL("/features");
    await expect(page.getByText("Built for serious SvelteKit products")).toBeVisible();

    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Pricing" }).click();
    await expect(page).toHaveURL("/pricing");
    await expect(page.getByRole("heading", { exact: true, name: "Starter" })).toBeVisible();

    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Blog" }).click();
    await expect(page).toHaveURL("/blog");
    await expect(page.getByRole("heading", { exact: true, name: "Blog" })).toBeVisible();
  });
});
