import { expect, test } from "./html-capture";

test.describe("Public Static Pages", () => {
  test("features page renders correctly", async ({ page }) => {
    const res = await page.goto("/features");
    expect(res?.status()).toBe(200);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toBeVisible();
  });

  test("pricing page loads successfully", async ({ page }) => {
    const res = await page.goto("/pricing");
    expect(res?.status()).toBe(200);
  });

  test("privacy page loads successfully", async ({ page }) => {
    const res = await page.goto("/privacy");
    expect(res?.status()).toBe(200);
  });

  test("terms page loads successfully", async ({ page }) => {
    const res = await page.goto("/terms");
    expect(res?.status()).toBe(200);
  });

  test("about page loads successfully", async ({ page }) => {
    const res = await page.goto("/about");
    expect(res?.status()).toBe(200);
  });

  test("homepage loads successfully", async ({ page }) => {
    const res = await page.goto("/");
    expect(res?.status()).toBe(200);
  });

  test("contact page loads successfully", async ({ page }) => {
    const res = await page.goto("/contact");
    expect(res?.status()).toBe(200);
  });
});

test("links each locale home by its canonical path", async ({ request }) => {
  const html = await (await request.get("/")).text();

  expect(html).toContain('href="/ur"');
  expect(html).not.toContain('href="/ur/"');
});
