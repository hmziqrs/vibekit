import { join } from "node:path";
import { chromium, type Page } from "@playwright/test";

import { ORIGIN } from "#root/tests/e2e/helpers/accounts.ts";
import { login, USER } from "#root/tests/e2e/helpers/auth.ts";

const output = join(import.meta.dir, "../src/lib/assets/home");

async function dismiss(page: Page, name: string): Promise<void> {
  const button = page.getByRole("button", { name });
  if (!(await button.isVisible())) return;
  await button.click();
  await button.waitFor({ state: "hidden" });
}

const browser = await chromium.launch(
  process.env["CHROMIUM_PATH"] ? { executablePath: process.env["CHROMIUM_PATH"] } : {},
);

try {
  for (const theme of ["light", "dark"] as const) {
    const context = await browser.newContext({
      baseURL: ORIGIN,
      colorScheme: theme,
      viewport: { height: 800, width: 1280 },
    });
    await context.addInitScript((value) => {
      localStorage.setItem("theme", value);
      localStorage.setItem("consent", "declined");
    }, theme);
    const page = await context.newPage();
    await login(page, { email: USER.email, password: USER.password });
    await page.goto("/app/dashboard", { waitUntil: "load" });
    await page.getByRole("heading", { level: 1 }).waitFor();
    await dismiss(page, "Accept Terms");
    await dismiss(page, "Skip for now");
    await page.mouse.move(0, 0);
    await page.waitForLoadState("networkidle");
    const shot = await new Bun.Image(await page.screenshot()).webp({ lossless: true }).bytes();
    await Bun.write(join(output, `app-${theme}.webp`), shot);
    await context.close();
  }
} finally {
  await browser.close();
}
