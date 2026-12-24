import { expect, test } from "./html-capture";

test.describe("auth pages", () => {
  test("login page shows form fields", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1, name: "Log in" })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
    await expect(page.getByText("Don't have an account?")).toBeVisible();
    await expect(page.getByRole("link", { name: "Create one" })).toBeVisible();
  });

  test("register page shows form fields", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByRole("heading", { level: 1, name: "Create account" })).toBeVisible();
    await expect(page.getByLabel("Name")).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Confirm password")).toBeVisible();
    await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
    await expect(page.getByText("Already have an account?")).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: "Sign in" })).toBeVisible();
  });

  test("forgot password page shows email input", async ({ page }) => {
    await page.goto("/forgot-password");
    await expect(page.getByRole("heading", { level: 1, name: "Reset password" })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByRole("button", { name: "Send reset link" })).toBeVisible();
    await expect(page.getByText(/remember.* your password/i)).toBeVisible();
  });

  test("reset password page shows invalid without token", async ({ page }) => {
    await page.goto("/reset-password");
    await expect(page.getByText("Invalid or missing reset token")).toBeVisible();
  });

  test("verify email page shows check your inbox without token", async ({ page }) => {
    await page.goto("/verify-email");
    await expect(page.getByRole("heading", { level: 1, name: "Verify email" })).toBeVisible();
    await expect(page.getByText("Check your inbox for a verification link")).toBeVisible();
  });

  test("login shows inline validation errors on empty submit", async ({ page }) => {
    await page.goto("/login");
    const submit = page.getByRole("button", { name: "Sign in", exact: true });
    await submit.click();
    await expect(page.getByText("Please enter a valid email address")).toBeVisible();
    await page.getByLabel("Email").fill("someone@example.com");
    await submit.click();
    await expect(page.getByText("Password is required")).toBeVisible();
  });

  test("register shows inline validation errors on empty submit", async ({ page }) => {
    await page.goto("/register");
    const submit = page.getByRole("button", { name: "Create account" });
    await submit.click();
    await expect(page.getByText("Name is required")).toBeVisible();
    await page.getByLabel("Name").fill("Someone");
    await submit.click();
    await expect(page.getByText("Please enter a valid email address")).toBeVisible();
    await page.getByLabel("Email").fill("someone@example.com");
    await submit.click();
    await expect(page.getByText("Password must be at least 8 characters")).toBeVisible();
    await page.getByLabel("Password", { exact: true }).fill("Someone12345");
    await submit.click();
    await expect(page.getByText("Please confirm your password")).toBeVisible();
  });

  test("forgot password shows inline validation error on empty submit", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByText("Please enter a valid email address")).toBeVisible();
  });
});
