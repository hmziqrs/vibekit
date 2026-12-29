import { expect, type Page } from "#root/tests/e2e/html-capture.ts";
import { ADMIN, adminSecret, signInByApi, type Credentials } from "./accounts";
import { totp } from "./totp";

export { ADMIN, USER } from "./accounts";

async function dismissCookieConsent(page: Page): Promise<void> {
  const banner = page.getByRole("region", { name: "Cookies" });
  if (await banner.isVisible()) await banner.getByRole("button", { name: "Only essential" }).click();
}

export async function login(page: Page, credentials: Credentials, next = "/app/dashboard"): Promise<void> {
  if (page.url().includes("/app/")) return;
  await signInByApi(page.context().request, credentials);
  await page.goto(next);
  await page.waitForURL(`**${next}`);
  await dismissCookieConsent(page);
}

export async function submitLoginForm(page: Page, { email, password }: Credentials): Promise<void> {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { exact: true, name: "Sign in" }).click();
}

export async function loginThroughForm(page: Page, credentials: Credentials): Promise<void> {
  await page.goto("/login");
  await submitLoginForm(page, credentials);
  if (credentials.email === ADMIN.email) await passTwoFactor(page);
  await page.waitForURL("**/app/**");
}

export async function passTwoFactor(page: Page): Promise<void> {
  await page.waitForURL("**/two-factor");
  await page
    .locator('[data-slot="input-otp"], input[autocomplete="one-time-code"]')
    .first()
    .fill(totp(await adminSecret()));
  await page.getByRole("button", { name: /verify/i }).click();
}

export async function logout(page: Page): Promise<void> {
  await dismissCookieConsent(page);
  await page.getByRole("button", { name: /log out/i }).click();
  await page.waitForURL(/\/(login.*)?$/);
}

export async function assertOnLogin(page: Page): Promise<void> {
  await page.waitForURL(/\/login/, { timeout: 10_000 });
  await expect(page).toHaveURL(/\/login/);
}

export async function loginAsAdmin(page: Page): Promise<void> {
  await login(page, ADMIN);
}

export async function goToItems(page: Page): Promise<void> {
  await loginAsAdmin(page);
  await page.getByRole("link", { name: "Items" }).first().click();
  await expect(page).toHaveURL("/app/items");
}

export async function goToAdmin(page: Page): Promise<void> {
  await login(page, ADMIN, "/admin/dashboard");
}
