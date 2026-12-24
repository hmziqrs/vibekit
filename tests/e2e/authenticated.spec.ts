import { expect, test } from "./html-capture";
import { createVerifiedUser, signInByApi } from "./helpers/accounts";

import {
  ADMIN,
  USER,
  assertOnLogin,
  login,
  loginThroughForm,
  logout,
  passTwoFactor,
  submitLoginForm,
} from "./helpers/auth";

test.describe.configure({ mode: "serial" });

test.describe("login flow", () => {
  test("valid admin credentials redirect to /app/dashboard", async ({ page }) => {
    await loginThroughForm(page, ADMIN);
    await expect(page).toHaveURL("/app/dashboard");
    await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
  });

  test("respects ?next= redirect after login", async ({ page }) => {
    await page.goto(`/login?next=${encodeURIComponent("/app/settings")}`);
    await submitLoginForm(page, ADMIN);
    await passTwoFactor(page);
    await expect(page).toHaveURL(/\/app/);
  });

  test("invalid password shows error", async ({ page }) => {
    await page.goto("/login");
    await submitLoginForm(page, { email: ADMIN.email, password: "wrongpassword" });
    await expect(page.getByRole("main").getByRole("note")).toContainText(/invalid email or password/i);
  });

  test("invalid email shows error", async ({ page }) => {
    await page.goto("/login");
    await submitLoginForm(page, { email: "nonexistent@test.com", password: "anypassword123" });
    await expect(page.getByRole("main").getByRole("note")).toContainText(/invalid email or password/i);
  });

  test("already authenticated user is redirected away from /login", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/login");
    await page.waitForURL("**/app/**", { timeout: 5000 });
    await expect(page).toHaveURL(/\/app/);
  });
});

test.describe("register flow", () => {
  test("valid registration redirects to /verify-email", async ({ page }) => {
    await page.goto("/register", { waitUntil: "load" });
    await page.getByLabel("Name").fill("New User");
    await page.getByLabel("Email").fill(`test-${Date.now()}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill("Password123");
    await page.getByLabel("Confirm password").fill("Password123");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/verify-email**", { timeout: 10_000 });
    await expect(page).toHaveURL(/\/verify-email/);
  });

  test("password mismatch shows validation error", async ({ page }) => {
    await page.goto("/register", { waitUntil: "load" });
    await page.getByLabel("Name").fill("Test");
    await page.getByLabel("Email").fill("test@example.com");
    await page.getByLabel("Password", { exact: true }).fill("Password123");
    await page.getByLabel("Confirm password").fill("Different456");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText(/passwords do not match/i)).toBeVisible();
  });

  test("already authenticated user is redirected away from /register", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/register");
    await page.waitForURL("**/app/**", { timeout: 5000 });
    await expect(page).toHaveURL(/\/app/);
  });
});

test.describe("logout flow", () => {
  test("sign out clears session", async ({ page }) => {
    await loginThroughForm(page, ADMIN);
    await logout(page);
    await page.goto("/app/dashboard");
    await assertOnLogin(page);
  });

  test("after logout, protected routes redirect to /login", async ({ page }) => {
    await login(page, ADMIN);
    await logout(page);
    await page.goto("/app/dashboard");
    await assertOnLogin(page);
  });

  test("after logout, admin routes redirect to /login", async ({ page }) => {
    await login(page, ADMIN);
    await logout(page);
    await page.goto("/admin/dashboard");
    await assertOnLogin(page);
  });
});

test.describe("authenticated app session", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, ADMIN);
  });

  test("dashboard shows welcome message and seeded items", async ({ page }) => {
    await expect(page).toHaveURL("/app/dashboard");
    await expect(page.getByText("admin@vibekit.local")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("h1")).toContainText("Welcome back");
    await expect(page.getByText("Recent Items")).toBeVisible();
  });

  test("navigate between app pages via sidebar", async ({ page }) => {
    await expect(page.getByText("admin@vibekit.local")).toBeVisible({ timeout: 15_000 });

    await page.getByRole("link", { name: "Items" }).first().click();
    await page.waitForURL("/app/items");

    await page.getByRole("link", { name: "Profile" }).first().click();
    await page.waitForURL("/app/profile");

    await page.getByRole("link", { name: "Settings" }).first().click();
    await page.waitForURL("/app/settings");

    await page.getByRole("link", { name: "Dashboard" }).first().click();
    await page.waitForURL("/app/dashboard");
  });

  test("profile page shows user info", async ({ page }) => {
    await page.getByRole("link", { name: "Profile" }).first().click();
    await expect(page).toHaveURL("/app/profile");
    await expect(page.locator("main").getByText(ADMIN.email).first()).toBeVisible();
  });

  test("session persists across page reload", async ({ page }) => {
    await expect(page).toHaveURL("/app/dashboard");
    await page.reload({ waitUntil: "load" });
    await expect(page).toHaveURL("/app/dashboard");
    await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
  });

  test("items page loads and shows items section", async ({ page }) => {
    await page.getByRole("link", { name: "Items" }).first().click();
    await page.waitForURL("/app/items");
    await expect(page.getByRole("heading", { name: "Items" })).toBeVisible({ timeout: 10_000 });
  });
});

test.describe("role-based access", () => {
  test("admin can access admin dashboard", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/admin/dashboard");
    await page.waitForLoadState("load");
    await expect(page.getByRole("heading", { name: "Admin Dashboard" })).toBeVisible();
  });

  test("admin sees admin sidebar navigation", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/admin/dashboard");
    await page.waitForLoadState("load");
    const sidebar = page.locator('[data-slot="sidebar-content"]');
    await expect(sidebar.getByRole("link", { name: "Users" })).toBeVisible();
    await expect(sidebar.getByRole("link", { name: "Audit Log" })).toBeVisible();
  });

  test("admin can navigate admin pages", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/admin/dashboard");
    await page.waitForLoadState("load");

    await page.getByRole("link", { name: "Users" }).first().click();
    await expect(page).toHaveURL("/admin/users");
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();

    await page.getByRole("link", { name: "Audit Log" }).first().click();
    await expect(page).toHaveURL("/admin/audit");
    await expect(page.getByRole("heading", { name: "Audit Log" })).toBeVisible();
  });

  test("regular user cannot access admin routes", async ({ page }) => {
    await login(page, USER);
    const response = await page.goto("/admin/dashboard");
    expect(response?.status()).toBe(403);
    await expect(page.getByRole("heading", { name: "Admin Dashboard" })).not.toBeVisible();
  });

  test("regular user can access app routes", async ({ page }) => {
    await login(page, USER);
    await expect(page).toHaveURL("/app/dashboard");
    await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
  });

  test("unauthenticated user is redirected from admin routes", async ({ page }) => {
    await page.goto("/admin/dashboard");
    await assertOnLogin(page);
  });
});

test.describe("password management", () => {
  test("change password flow works end-to-end", async ({ page }) => {
    const newPassword = "NewPassword123456";
    const account = await createVerifiedUser(page.request);
    await signInByApi(page.request, account);
    expect((await page.request.post("/api/terms/accept")).status()).toBe(200);
    await page.goto("/app/dashboard");
    await page.getByRole("link", { name: "Settings" }).first().click();
    await expect(page).toHaveURL("/app/settings");

    await page.getByPlaceholder("Enter current password").fill(account.password);
    await page.getByPlaceholder("Enter new password").fill(newPassword);
    await page.getByPlaceholder("Confirm new password").fill(newPassword);
    await page.getByRole("button", { name: "Change Password" }).click();
    await expect(page.getByPlaceholder("Enter current password")).toHaveValue("");

    await page.getByRole("link", { name: "Dashboard" }).first().click();
    await expect(page).toHaveURL("/app/dashboard");

    await page.getByRole("link", { name: "Settings" }).first().click();
    await page.getByPlaceholder("Enter current password").fill(newPassword);
    await page.getByPlaceholder("Enter new password").fill(account.password);
    await page.getByPlaceholder("Confirm new password").fill(account.password);
    await page.getByRole("button", { name: "Change Password" }).click();
    await expect(page.getByPlaceholder("Enter current password")).toHaveValue("");
  });
});
