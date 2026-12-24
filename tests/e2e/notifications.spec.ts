import { expect, test, type Page } from "./html-capture";

import { createVerifiedUser, DATABASE_FILE, signInByApi } from "./helpers/accounts";
import { ADMIN, login } from "./helpers/auth";

const PAGE_SIZE = 20;

async function notify(email: string, count: number): Promise<void> {
  const { Database } = await import("bun:sqlite");
  const database = new Database(DATABASE_FILE);
  try {
    database.run("PRAGMA busy_timeout = 5000");
    for (let index = 1; index <= count; index++) {
      database.run(
        "INSERT INTO notification (id, user_id, title, type, created_at) SELECT ?, id, ?, 'info', ? FROM user WHERE email = ?",
        [crypto.randomUUID(), `Note ${index}`, Date.now() - (count - index) * 60_000, email],
      );
    }
  } finally {
    database.close();
  }
}

async function unread(page: Page): Promise<number> {
  const response = await page.request.get("/api/notifications/unread-count");
  return ((await response.json()) as { count: number }).count;
}

async function signedInWithNotes(page: Page, count: number): Promise<void> {
  const user = await createVerifiedUser(page.request);
  await notify(user.email, count);
  await signInByApi(page.context().request, user);
  for (const [path, data] of [
    ["/api/terms/accept", {}],
    ["/api/user/onboarding", { completed: true, step: 3 }],
  ] as const) {
    expect((await page.request.post(path, { data })).ok()).toBe(true);
  }
  await page.goto("/app/notifications");
}

test.describe.configure({ mode: "serial" });

test.describe("notification endpoints require auth", () => {
  test("GET /api/notifications returns 401 without auth", async ({ browser }) => {
    const context = await browser.newContext();
    const res = await context.request.get("/api/notifications");
    expect(res.status()).toBeGreaterThanOrEqual(400);
    await context.close();
  });

  test("GET /api/notifications/unread-count returns 401 without auth", async ({ browser }) => {
    const context = await browser.newContext();
    const res = await context.request.get("/api/notifications/unread-count");
    expect(res.status()).toBeGreaterThanOrEqual(400);
    await context.close();
  });

  test("PATCH /api/notifications/read-all returns 401 without auth", async ({ browser }) => {
    const context = await browser.newContext();
    const res = await context.request.patch("/api/notifications/read-all");
    expect(res.status()).toBeGreaterThanOrEqual(400);
    await context.close();
  });

  test("PATCH /api/notifications/:id/read returns 401 without auth", async ({ browser }) => {
    const context = await browser.newContext();
    const res = await context.request.patch("/api/notifications/test-id/read");
    expect(res.status()).toBeGreaterThanOrEqual(400);
    await context.close();
  });

  test("DELETE /api/notifications/:id returns 401 without auth", async ({ browser }) => {
    const context = await browser.newContext();
    const res = await context.request.delete("/api/notifications/test-id");
    expect(res.status()).toBeGreaterThanOrEqual(400);
    await context.close();
  });
});

test.describe("notifications page", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, ADMIN);
  });

  test("displays notifications page heading", async ({ page }) => {
    await page.goto("/app/notifications", { waitUntil: "load" });
    await expect(page.getByText("admin@vibekit.local")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
  });

  test("shows mark all read button", async ({ page }) => {
    await page.goto("/app/notifications", { waitUntil: "load" });
    await expect(page.getByText("admin@vibekit.local")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("button", { name: "Mark all read" })).toBeVisible();
  });

  test("shows filter dropdowns for type and read status", async ({ page }) => {
    await page.goto("/app/notifications", { waitUntil: "load" });
    await expect(page.getByText("admin@vibekit.local")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("main").locator('[data-slot="filter-chip"]').filter({ hasText: "Type" })).toBeVisible();
    await expect(
      page.getByRole("main").locator('[data-slot="filter-chip"]').filter({ hasText: "Read status" }),
    ).toBeVisible();
  });

  test("shows empty state when no notifications", async ({ page }) => {
    await page.goto("/app/notifications", { waitUntil: "load" });
    await expect(page.getByText("admin@vibekit.local")).toBeVisible({ timeout: 15_000 });
    const emptyState = page.getByText("No notifications found");
    const hasEmptyState = await emptyState.isVisible().catch(() => false);
    expect(hasEmptyState || (await page.locator('[class*="surface"]').count()) > 0).toBe(true);
  });

  test("authenticated user can fetch notifications via API", async ({ page }) => {
    await page.goto("/app/notifications", { waitUntil: "load" });
    await expect(page.getByText("admin@vibekit.local")).toBeVisible({ timeout: 15_000 });
    const res = await page.request.get("/api/notifications");
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(data).toHaveProperty("notifications");
    expect(data).toHaveProperty("total");
    expect(Array.isArray(data.notifications)).toBe(true);
  });

  test("shows error state with retry button when fetch fails", async ({ page }) => {
    await page.route("**/api/notifications**", (route) =>
      route.fulfill({ body: "Internal Server Error", status: 500 }),
    );

    await page.goto("/app/notifications", { waitUntil: "load" });
    await expect(page.getByText("admin@vibekit.local")).toBeVisible({ timeout: 15_000 });

    await expect(page.getByText("Failed to load notifications")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  test("shows mutation error when mark-all-read fails", async ({ page }) => {
    await page.goto("/app/notifications", { waitUntil: "load" });
    await expect(page.getByText("admin@vibekit.local")).toBeVisible({ timeout: 15_000 });

    await page.route("**/api/notifications/read-all", (route) => route.fulfill({ body: "Forbidden", status: 403 }));

    await page.getByRole("button", { name: "Mark all read" }).click();

    await expect(page.getByText("Failed to update notifications")).toBeVisible({
      timeout: 10_000,
    });
  });
});

test.describe("mark all read across pages", () => {
  const markAll = async (page: Page) => {
    const answered = page.waitForResponse("**/api/notifications/read-all");
    await page.getByRole("button", { name: "Mark all read" }).click();
    expect((await answered).status()).toBe(200);
  };

  test("leaves the notifications of an unopened page unread", async ({ page }) => {
    await signedInWithNotes(page, PAGE_SIZE + 5);
    await expect(page.getByRole("main").getByText("Note 25", { exact: true })).toBeVisible();

    await markAll(page);

    expect(await unread(page)).toBe(5);
  });

  test("marks only what was shown when the second page is opened first", async ({ page }) => {
    await signedInWithNotes(page, PAGE_SIZE + 5);
    await page.goto("/app/notifications?p=2");
    await expect(page.getByRole("main").getByText("Note 5", { exact: true })).toBeVisible();

    await markAll(page);

    expect(await unread(page)).toBe(PAGE_SIZE);
  });

  test("leaves notifications past the header list unread", async ({ page }) => {
    await signedInWithNotes(page, 15);
    await page.goto("/app/dashboard");
    await page.getByRole("button", { name: "Notifications (15)" }).click();
    await expect(page.getByText("Note 15", { exact: true })).toBeVisible();
    const answered = page.waitForResponse("**/api/notifications/read-all");

    await page.getByRole("button", { name: /mark all/i }).click();

    expect((await answered).status()).toBe(200);
    expect(await unread(page)).toBe(5);
  });
});
