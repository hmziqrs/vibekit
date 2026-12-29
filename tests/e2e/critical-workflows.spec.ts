import { expect, test, type Page } from "./html-capture";

import { ADMIN, USER, login } from "./helpers/auth";
import { fillPastOnePage } from "./helpers/content";

test.describe.configure({ mode: "serial" });

test.describe("public pages", () => {
  test("homepage loads and has title", async ({ page }) => {
    const res = await page.goto("/", { waitUntil: "load" });
    expect(res?.status()).toBe(200);
    await expect(page).toHaveTitle(/Vibekit/);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  });

  test("pricing page shows two plans", async ({ page }) => {
    await page.goto("/pricing", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: "Pricing" })).toBeVisible();
    const starter = page
      .locator('[data-slot="pricing-card"]')
      .filter({ has: page.getByRole("heading", { name: "Starter" }) });
    const pro = page
      .locator('[data-slot="pricing-card"]')
      .filter({ has: page.getByRole("heading", { exact: true, name: "Pro" }) });
    await expect(starter).toContainText("$0");
    await expect(starter).toContainText("/month");
    await expect(pro).toContainText("$29");
    await expect(pro).toContainText("/month");
    await expect(starter.getByRole("link", { name: "Get started free" })).toBeVisible();
    await expect(pro.getByRole("link", { name: "Get Started" })).toBeVisible();
  });

  test("pricing page lists its plans and trial terms", async ({ page }) => {
    await page.goto("/pricing", { waitUntil: "load" });
    await expect(page.getByRole("heading", { name: "Plans" })).toBeAttached();
    await expect(page.locator('[data-slot="pricing-card"]')).toHaveCount(2);
    await expect(page.getByText("14-day free trial")).toBeVisible();
  });

  test("features page loads", async ({ page }) => {
    const res = await page.goto("/features", { waitUntil: "load" });
    expect(res?.status()).toBe(200);
    await expect(page).toHaveTitle(/Features/);
  });

  test("blog index shows articles and search", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });
    await expect(page.getByRole("heading", { name: "Blog" })).toBeVisible();
    await expect(page.getByRole("searchbox", { name: "Search articles" })).toBeVisible();
    await expect(page.getByText(/Showing \d+-\d+ of \d+ article/)).toBeVisible();
  });

  test("blog post page has content and metadata", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });
    const firstPost = page.locator("article a").first();
    if (await firstPost.isVisible()) {
      await firstPost.click();
      await page.waitForLoadState("load");
      await expect(page.locator("article").first()).toBeVisible();
      await expect(page.getByText(/min(ute)? read/).first()).toBeVisible();
    }
  });

  test("contact page loads", async ({ page }) => {
    const res = await page.goto("/contact", { waitUntil: "load" });
    expect(res?.status()).toBe(200);
  });

  test("privacy page loads", async ({ page }) => {
    const res = await page.goto("/privacy", { waitUntil: "load" });
    expect(res?.status()).toBe(200);
  });

  test("terms page loads", async ({ page }) => {
    const res = await page.goto("/terms", { waitUntil: "load" });
    expect(res?.status()).toBe(200);
  });
});

test.describe("SEO meta tags on public pages", () => {
  test("homepage has og:url meta tag", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });
    const ogUrl = await page.evaluate(() => {
      const el = document.querySelector('meta[property="og:url"]');
      return el?.getAttribute("content");
    });
    expect(ogUrl).toBeTruthy();
  });

  test("pricing page has no noindex tag", async ({ page }) => {
    await page.goto("/pricing", { waitUntil: "load" });
    const robots = await page.evaluate(() => {
      const el = document.querySelector('meta[name="robots"]');
      return el?.getAttribute("content");
    });
    expect(robots ?? "").not.toContain("noindex");
  });

  test("blog post has og:image", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });
    const firstPost = page.locator("article a").first();
    if (await firstPost.isVisible()) {
      await firstPost.click();
      await page.waitForLoadState("load");
      const ogImage = await page.evaluate(() => {
        const el = document.querySelector('meta[property="og:image"]');
        return el?.getAttribute("content");
      });
      expect(ogImage).toBeTruthy();
    }
  });
});

test.describe("noindex on protected routes", () => {
  test("app routes are named and have noindex, nofollow", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/app/dashboard", { waitUntil: "load" });
    const robots = await page.evaluate(() => {
      const el = document.querySelector('meta[name="robots"]');
      return el?.getAttribute("content");
    });
    expect(robots).toBe("noindex, nofollow");
    await expect(page).toHaveTitle(/Dashboard/);
  });

  test("admin routes are named and have noindex, nofollow", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/admin/dashboard", { waitUntil: "load" });
    const robots = await page.evaluate(() => {
      const el = document.querySelector('meta[name="robots"]');
      return el?.getAttribute("content");
    });
    expect(robots).toBe("noindex, nofollow");
    await expect(page).toHaveTitle(/Admin/);
  });
});

test.describe("app dashboard", () => {
  let authedPage: Page;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    authedPage = await context.newPage();
    await login(authedPage, ADMIN);
  });

  test.afterAll(async () => {
    await authedPage.context().close();
  });

  test("dashboard shows welcome message", async () => {
    await authedPage.goto("/app/dashboard", { waitUntil: "load" });
    await expect(authedPage.getByText(/Welcome back/)).toBeVisible();
  });

  test("dashboard shows stat cards", async () => {
    await expect(authedPage.getByText("Active Items")).toBeVisible();
    await expect(authedPage.getByText("Total Created")).toBeVisible();
    await expect(authedPage.getByText("This Week")).toBeVisible();
  });

  test("dashboard shows quick actions", async () => {
    await expect(authedPage.getByRole("link", { name: "New Item" })).toBeVisible();
    await expect(authedPage.getByRole("link", { name: "Edit Profile" })).toBeVisible();
  });

  test("sidebar navigation has all sections", async () => {
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Dashboard" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Items" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Notifications" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Organizations" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Profile" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Settings" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "API Keys" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Integrations" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Webhooks" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Admin Panel" }),
    ).toBeVisible();
  });

  test("notification bell is visible", async () => {
    await expect(authedPage.getByRole("button", { name: "Notifications" })).toBeVisible();
  });

  test("recent activity section loads", async () => {
    await expect(authedPage.getByText("Recent Activity")).toBeVisible();
  });
});

test.describe("notifications page", () => {
  let authedPage: Page;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    authedPage = await context.newPage();
    await login(authedPage, ADMIN);
  });

  test.afterAll(async () => {
    await authedPage.context().close();
  });

  test("shows heading and controls", async () => {
    await authedPage.goto("/app/notifications", { waitUntil: "load" });
    await expect(authedPage.getByRole("heading", { name: "Notifications" })).toBeVisible();
    await expect(authedPage.getByRole("button", { name: "Mark all read" })).toBeVisible();
  });

  test("has type filter dropdown", async () => {
    const filters = authedPage.getByRole("main");
    await filters.locator('[data-slot="filter-chip"]').filter({ hasText: "Type" }).locator("summary").click();
    await expect(authedPage.getByRole("radiogroup", { name: "Type" }).getByRole("radio")).toHaveCount(4);
  });

  test("has read status filter dropdown", async () => {
    const filters = authedPage.getByRole("main");
    await filters.locator('[data-slot="filter-chip"]').filter({ hasText: "Read status" }).locator("summary").click();
    await expect(authedPage.getByRole("radiogroup", { name: "Read status" }).getByRole("radio")).toHaveCount(2);
  });

  test("notifications API returns valid structure", async () => {
    const res = await authedPage.request.get("/api/notifications");
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(data).toHaveProperty("notifications");
    expect(data).toHaveProperty("total");
    expect(typeof data.total).toBe("number");
  });
});

test.describe("settings page", () => {
  let authedPage: Page;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    authedPage = await context.newPage();
    await login(authedPage, ADMIN);
  });

  test.afterAll(async () => {
    await authedPage.context().close();
  });

  test("shows all settings sections", async () => {
    await authedPage.goto("/app/settings", { waitUntil: "load" });
    const sections = [
      "Change Password",
      "Two-Factor Authentication",
      "Connected Accounts",
      "Active Sessions",
      "Security Activity",
      "Passkeys",
      "Export Your Data",
      "Deactivate Account",
      "Delete Account",
    ];
    for (const section of sections) {
      await expect(authedPage.getByRole("heading", { exact: true, name: section })).toBeVisible();
    }
  });

  test("shows connected accounts with Google and GitHub", async () => {
    const accounts = authedPage.getByRole("region", { name: "Connected Accounts" });
    await expect(accounts.getByText("Google")).toBeVisible();
    await expect(accounts.getByText("GitHub")).toBeVisible();
    await expect(authedPage.getByRole("button", { name: "Connect" }).first()).toBeVisible();
  });

  test("shows active sessions list", async () => {
    await expect(authedPage.getByText("Chrome on macOS").first()).toBeVisible();
  });

  test("shows security activity entries", async () => {
    await expect(authedPage.getByText("Sign In").first()).toBeVisible();
  });

  test("passkey section has add button", async () => {
    await expect(authedPage.getByRole("button", { name: "Add Passkey" })).toBeVisible();
  });

  test("data export button exists", async () => {
    await expect(authedPage.getByRole("button", { name: "Download My Data" })).toBeVisible();
  });
});

test.describe("admin dashboard", () => {
  let authedPage: Page;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    authedPage = await context.newPage();
    await login(authedPage, ADMIN);
  });

  test.afterAll(async () => {
    await authedPage.context().close();
  });

  test("shows admin heading", async () => {
    await authedPage.goto("/admin/dashboard", { waitUntil: "load" });
    await expect(authedPage.getByRole("heading", { name: "Admin Dashboard" })).toBeVisible();
  });

  test("shows stat cards with values", async () => {
    await expect(authedPage.getByRole("main").getByText("Users", { exact: true }).first()).toBeVisible();
    await expect(authedPage.getByRole("main").getByText("Blog Posts", { exact: true }).first()).toBeVisible();
    await expect(authedPage.getByRole("main").getByText("Items", { exact: true }).first()).toBeVisible();
    await expect(authedPage.getByRole("main").getByText("Active Users", { exact: true }).first()).toBeVisible();
  });

  test("admin sidebar has all nav links", async () => {
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Dashboard" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Users" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Blog" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Media" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Moderation" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Audit Log" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Integrations" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Feature Flags" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Experiments" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Webhooks" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Settings" }),
    ).toBeVisible();
    await expect(
      authedPage.locator('[data-slot="sidebar"]').getByRole("link", { exact: true, name: "Back to App" }),
    ).toBeVisible();
  });

  test("shows recent activity with entries", async () => {
    await expect(authedPage.getByText("Recent Activity")).toBeVisible();
    await expect(authedPage.getByText("View all")).toBeVisible();
  });
});

test.describe("admin blog management", () => {
  let authedPage: Page;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    authedPage = await context.newPage();
    await login(authedPage, ADMIN);
  });

  test.afterAll(async () => {
    await authedPage.context().close();
  });

  test("blog list page shows posts table", async () => {
    await authedPage.goto("/admin/blog", { waitUntil: "load" });
    await expect(authedPage.getByRole("heading", { name: "Blog Posts" })).toBeVisible();
    await expect(authedPage.getByRole("link", { name: "New Post" })).toBeVisible();
    await expect(authedPage.getByRole("columnheader", { name: "Title" })).toBeVisible();
    await expect(authedPage.getByRole("columnheader", { name: "Status" })).toBeVisible();
  });

  test("blog list has status filter tabs", async () => {
    await expect(authedPage.getByRole("group", { name: "Status" }).getByRole("button", { name: "All" })).toBeVisible();
    await expect(
      authedPage.getByRole("group", { name: "Status" }).getByRole("button", { name: "Draft" }),
    ).toBeVisible();
    await expect(
      authedPage.getByRole("group", { name: "Status" }).getByRole("button", { name: "Scheduled" }),
    ).toBeVisible();
    await expect(
      authedPage.getByRole("group", { name: "Status" }).getByRole("button", { name: "Published" }),
    ).toBeVisible();
    await expect(
      authedPage.getByRole("group", { name: "Status" }).getByRole("button", { name: "Archived" }),
    ).toBeVisible();
    await expect(
      authedPage.getByRole("group", { name: "Status" }).getByRole("button", { name: "Trash" }),
    ).toBeVisible();
  });

  test("blog list has search and sort controls", async () => {
    await expect(authedPage.getByPlaceholder("Search posts...")).toBeVisible();
    const sortSelect = authedPage.getByRole("combobox", { name: "Sort posts" });
    await expect(sortSelect).toBeVisible();
  });

  test("blog list has pagination", async () => {
    const ids = await fillPastOnePage(authedPage.request);
    await authedPage.reload();
    await expect(authedPage.getByText(/1–20 of \d+/)).toBeVisible();
    await expect(authedPage.getByRole("navigation", { name: "Pages" })).toBeVisible();
    const removed = await authedPage.request.post("/api/blog/bulk-delete", { data: { ids } });
    expect(removed.status()).toBe(200);
  });
});

test.describe("API keys page", () => {
  let authedPage: Page;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    authedPage = await context.newPage();
    await login(authedPage, ADMIN);
  });

  test.afterAll(async () => {
    await authedPage.context().close();
  });

  test("API keys page loads with heading", async () => {
    await authedPage.goto("/app/settings/api-keys", { waitUntil: "load" });
    await expect(authedPage.getByRole("heading", { name: /API Keys/i })).toBeVisible();
  });

  test("has create API key button", async () => {
    await expect(authedPage.getByRole("button", { name: /Create/i })).toBeVisible();
  });

  test("API keys endpoint returns data", async () => {
    const res = await authedPage.request.get("/api/api-keys");
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.keys)).toBe(true);
  });
});

test.describe("auth redirection", () => {
  test("unauthenticated user redirected from /app to login", async ({ page }) => {
    await page.goto("/app/dashboard");
    expect(page.url()).not.toContain("/app/dashboard");
  });

  test("unauthenticated user redirected from /admin", async ({ page }) => {
    await page.goto("/admin/dashboard");
    expect(page.url()).not.toContain("/admin/dashboard");
  });

  test("login page loads", async ({ page }) => {
    await page.goto("/login", { waitUntil: "load" });
    const url = page.url();
    expect(url.endsWith("/login") || url.includes("/app")).toBe(true);
  });

  test("register page loads", async ({ page }) => {
    const res = await page.goto("/register", { waitUntil: "load" });
    expect(res?.status()).toBe(200);
  });
});

test.describe("skip link accessibility", () => {
  test("public pages have skip to content link", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeVisible();
  });

  test("app pages have skip to content link", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/app/dashboard", { waitUntil: "load" });
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeVisible();
  });

  test("admin pages have skip to content link", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/admin/dashboard", { waitUntil: "load" });
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeVisible();
  });
});

test.describe("language switcher", () => {
  test("language switcher is present on public pages", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator("details[data-locale]").first()).toBeVisible();
  });

  test("language switcher shows English", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator("details[data-locale] summary").first()).toContainText("English");
  });
});

test.describe("app dashboard search", () => {
  test("search bar is visible with keyboard shortcut hint", async ({ page }) => {
    await login(page, USER);
    await page.goto("/app/dashboard");
    await expect(page.getByText("Search...")).toBeVisible();
    await expect(page.getByText("⌘K")).toBeVisible();
  });
});
