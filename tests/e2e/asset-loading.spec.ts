import { expect, test } from "./html-capture";

const API_REFERENCE = /^https:\/\/cdn\.jsdelivr\.net\/npm\/@scalar\/api-reference@\d+\.\d+\.\d+\//;

test.describe("asset loading", () => {
  test("a hashed file is cached for good, and a missing one is not", async ({ page, request }) => {
    await page.goto("/");
    const script = await page.locator('link[rel="modulepreload"]').first().getAttribute("href");
    const found = await request.get(script ?? "");
    expect(found.status()).toBe(200);
    expect(found.headers()["cache-control"]).toContain("immutable");

    const missing = await request.get("/_app/immutable/chunks/gone.js");
    expect(missing.status()).toBe(404);
    expect(missing.headers()["cache-control"]).not.toContain("immutable");
  });

  test("the API reference loads a pinned, verified script, and only once its tab opens", async ({ page }) => {
    const requested: string[] = [];
    await page.route("https://cdn.jsdelivr.net/**", (route) => {
      requested.push(route.request().url());
      return route.abort();
    });

    await page.goto("/docs");
    expect(requested).toEqual([]);

    await page.getByRole("tab", { name: "Reference" }).click();
    await expect.poll(() => requested.length).toBe(1);
    expect(requested[0]).toMatch(API_REFERENCE);
    await expect(page.locator('script[src*="@scalar/api-reference"]')).toHaveAttribute("integrity", /^sha384-/);
  });
});
