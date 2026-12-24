import { expect, test } from "./html-capture";
import { ORIGIN } from "./helpers/accounts";

function visitorInteractionTests(): void {
  test("cookie consent dialog has accept button", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const banner = page.getByRole("region", { name: "Cookies" });
    await expect(banner.getByRole("button", { name: "Accept all" })).toBeVisible();
    await expect(banner.getByRole("button", { name: "Only essential" })).toBeVisible();
  });

  test("cookie consent can be interacted with", async ({ page }) => {
    await page.goto("/?t=" + Date.now());
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const banner = page.getByRole("region", { name: "Cookies" });
    await banner.getByRole("button", { name: "Only essential" }).click();
    await expect(banner).not.toBeVisible();
  });

  test("newsletter subscription form exists on blog", async ({ page }) => {
    await page.goto("/blog");
    await expect(page.getByText("Subscribe to the newsletter").first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Email address" }).first()).toBeVisible();
  });

  test("skip to content link exists", async ({ page }) => {
    await page.goto("/");
    const skipLink = page.getByRole("link", { name: "Skip to content" });
    await expect(skipLink).toBeAttached();
  });

  test("footer has legal links", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Privacy Policy" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Terms of Service" })).toBeVisible();
  });

  test("footer has social links", async ({ page }) => {
    await page.goto("/");
    const githubLinks = page.getByRole("link", { name: "GitHub" });
    await expect(githubLinks.first()).toBeVisible();
  });

  test("pricing page shows two plans", async ({ page }) => {
    await page.goto("/pricing");
    const starter = page.getByRole("heading", { exact: true, name: "Starter" });
    const pro = page.getByRole("heading", { exact: true, name: "Pro" });
    await expect(starter).toBeVisible();
    await expect(pro).toBeVisible();
  });

  test("404 page works for unknown routes", async ({ page }) => {
    const response = await page.goto("/this-page-does-not-exist-at-all");
    expect(response?.status()).toBe(404);
  });
}

test.describe("public pages — extended coverage", () => {
  test("terms page loads with version info", async ({ page }) => {
    await page.goto("/terms");
    await expect(page.getByRole("heading", { name: "Terms of Service" })).toBeVisible();
    await expect(page.getByText("Version 2")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Acceptance" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Limitation of Liability" })).toBeVisible();
  });

  test("privacy page loads", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: "Privacy Policy" })).toBeVisible();
  });

  test("docs page loads with API documentation", async ({ page }) => {
    await page.goto("/docs");
    await expect(page.getByRole("heading", { name: "API Documentation" })).toBeVisible();
    await expect(page.getByText("Quick Start")).toBeVisible();
    await expect(page.getByText("Create an API Key")).toBeVisible();
  });

  test("docs page has code examples in multiple languages", async ({ page }) => {
    await page.goto("/docs");
    await expect(page.getByRole("tab", { name: "curl" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "javascript" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "python" })).toBeVisible();
  });

  test("docs page has authentication section", async ({ page }) => {
    await page.goto("/docs");
    await page.getByRole("tab", { name: "Authentication" }).click();
    await expect(
      page
        .getByText(/Bearer/i)
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
  });

  test("robots.txt returns valid content", async ({ page }) => {
    const response = await page.goto("/robots.txt");
    expect(response?.status()).toBe(200);
    const body = await response?.text();
    expect(body).toContain("User-agent: *");
    expect(body).toContain("Allow: /");
    expect(body).toContain("Sitemap:");
    expect(body).toContain("https://vibekit.link/sitemap-index.xml");
  });

  test("sitemap.xml returns valid XML", async ({ page }) => {
    const response = await page.goto("/sitemap.xml");
    expect(response?.status()).toBe(200);
    const body = await response?.text();
    expect(body).toContain("<?xml");
    expect(body).toContain("<sitemapindex");
    expect(body).toContain("<loc>");

    const pages = await page.request.get("/sitemap-0.xml");
    const urls = await pages.text();
    expect(urls).toContain("<urlset");
    expect(urls).toContain("<url>");
    expect(urls).toContain("<loc>");
  });

  test("blog feed.xml returns valid RSS", async ({ page }) => {
    const response = await page.goto("/blog/feed.xml");
    expect(response?.status()).toBe(200);
    const body = await response?.text();
    expect(body).toContain("<?xml");
    expect(body).toContain("<rss");
    expect(body).toContain("<channel");
    expect(body).toContain("Vibekit Blog");
    expect(body).toContain("<atom:link");
    expect(body).toContain(ORIGIN);
  });

  test("blog index has search functionality", async ({ page }) => {
    await page.goto("/blog");
    await expect(page.getByRole("heading", { name: "Blog" })).toBeVisible();
    const searchBox = page.getByRole("searchbox", { name: "Search articles" });
    await expect(searchBox).toBeVisible();
  });

  test("contact page loads with form", async ({ page }) => {
    await page.goto("/contact");
    await expect(page.getByRole("heading", { name: /contact/i })).toBeVisible();
  });

  visitorInteractionTests();
});
