import { existsSync } from "node:fs";

import { expect, test, type APIRequestContext } from "./html-capture";
import { loginAsAdmin } from "./helpers/auth";

const PRERENDERED = ["/", "/features", "/about", "/privacy", "/terms"];
const SERVER_RENDERED = [
  "/pricing",
  "/contact",
  "/blog",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
];
const CLIENT_RENDERED = [
  "/app",
  "/app/dashboard",
  "/app/items",
  "/app/profile",
  "/app/settings",
  "/admin",
  "/admin/dashboard",
  "/admin/users",
  "/admin/blog",
  "/admin/audit",
];
const POPULATED_TEXT = 200;
const EMPTY_SHELL_TEXT = 100;

function bodyText(html: string): string {
  const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? "";
  return body
    .replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function prerenderedFile(path: string): string {
  return `build/prerendered${path === "/" ? "/index" : path}.html`;
}

async function populatedHtml(request: APIRequestContext, path: string): Promise<string> {
  const response = await request.get(path, { maxRedirects: 0 });
  expect(response.status(), path).toBe(200);
  const html = await response.text();
  expect(bodyText(html).length, path).toBeGreaterThan(POPULATED_TEXT);
  return html;
}

test.describe("Rendering Strategy Audit — Production Build", () => {
  test("route-by-route production build rendering proof", async ({ request }) => {
    for (const path of PRERENDERED) {
      await populatedHtml(request, path);
      expect(existsSync(prerenderedFile(path)), path).toBe(true);
    }
    for (const path of SERVER_RENDERED) {
      await populatedHtml(request, path);
      expect(existsSync(prerenderedFile(path)), path).toBe(false);
    }
    for (const path of CLIENT_RENDERED) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBeGreaterThanOrEqual(300);
      expect(response.status(), path).toBeLessThan(400);
    }
  });
});

test.describe("Authenticated CSR Rendering Proof", () => {
  test("login then prove SPA routes render client-side", async ({ page }) => {
    await loginAsAdmin(page);
    for (const path of CLIENT_RENDERED) {
      const response = await page.request.get(path);
      expect(response.status(), path).toBe(200);
      expect(bodyText(await response.text()).length, path).toBeLessThan(EMPTY_SHELL_TEXT);
      await page.goto(path);
      await expect(page.getByRole("main").getByRole("heading").first(), path).toBeVisible();
    }
  });
});
