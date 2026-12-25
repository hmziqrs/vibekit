import { expect, test, type Page } from "@playwright/test";

const GOOGLE = /https:\/\/([^/]+\.)?(googletagmanager|google-analytics|googleapis|google)\.com\//;

async function fakeGoogle(page: Page): Promise<string[]> {
  const requested: string[] = [];
  await page.route(GOOGLE, async (route) => {
    const url = route.request().url();
    requested.push(url);
    const headers = { "access-control-allow-headers": "*", "access-control-allow-origin": "*" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ headers, status: 204 });
    if (url.includes("/gtag/js")) return route.fulfill({ body: "", contentType: "text/javascript" });
    if (url.includes("webConfig")) return route.fulfill({ headers, json: { appId: "e2e", measurementId: "G-E2E" } });
    return route.fulfill({
      headers,
      json: { authToken: { expiresIn: "604800s", token: "t" }, fid: "cccccccccccccccccccccc", refreshToken: "r" },
    });
  });
  return requested;
}

const sent = (page: Page) =>
  page.evaluate(() =>
    ((window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []).map((entry) =>
      JSON.stringify(Array.from(entry)),
    ),
  );

const pageViews = async (page: Page) => (await sent(page)).filter((entry) => entry.includes('"page_view"'));

test.describe("analytics", () => {
  test("asks Google for nothing until the visitor accepts", async ({ page }) => {
    const requested = await fakeGoogle(page);
    await page.goto("/");
    const banner = page.getByRole("region", { name: "Cookies" });
    await banner.getByRole("button", { name: "Only essential" }).click();
    await expect(banner).toBeHidden();
    await page.goto("/features");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(requested).toEqual([]);
  });

  test("counts pages after consent and is not blocked by the page policy", async ({ page }) => {
    const blocked: string[] = [];
    page.on("console", (message) => {
      if (/content security policy/i.test(message.text())) blocked.push(message.text());
    });
    const requested = await fakeGoogle(page);
    await page.goto("/");
    await page.getByRole("region", { name: "Cookies" }).getByRole("button", { name: "Accept all" }).click();
    await expect.poll(() => requested.some((url) => url.includes("/gtag/js"))).toBe(true);
    await expect.poll(async () => (await pageViews(page)).length).toBe(1);
    await page.getByRole("link", { name: "Features" }).first().click();
    await expect.poll(async () => (await pageViews(page)).at(-1)).toContain('"page_path":"/features"');
    expect(blocked).toEqual([]);
  });

  test("never sends a reset token", async ({ page }) => {
    await fakeGoogle(page);
    await page.addInitScript(() => localStorage.setItem("consent", "accepted"));
    await page.goto("/reset-password?token=very-secret");
    await expect.poll(async () => (await pageViews(page)).length).toBe(1);
    expect((await sent(page)).join("\n")).not.toContain("very-secret");
  });

  test("lets a visitor change the choice from the privacy page", async ({ page }) => {
    await fakeGoogle(page);
    await page.addInitScript(() => localStorage.setItem("consent", "accepted"));
    await page.goto("/privacy");
    const banner = page.getByRole("region", { name: "Cookies" });
    await expect(banner).toBeHidden();
    await page.getByRole("button", { name: "Change cookie choice" }).click();
    await banner.getByRole("button", { name: "Only essential" }).click();
    expect(await page.evaluate(() => localStorage.getItem("consent"))).toBe("declined");
  });
});
