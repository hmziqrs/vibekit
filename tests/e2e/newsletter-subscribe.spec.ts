import { expect, test } from "./html-capture";

test.describe("Newsletter Subscribe — Submission", () => {
  test("subscribe API accepts valid email", async ({ request }) => {
    const res = await request.post("/api/newsletter/subscribe", {
      data: { email: `e2e-test-${Date.now()}@example.com` },
      headers: { "Content-Type": "application/json" },
    });
    expect([200, 201, 409]).toContain(res.status());
  });

  test("subscribe API rejects empty email", async ({ request }) => {
    const res = await request.post("/api/newsletter/subscribe", {
      data: { email: "" },
      headers: { "Content-Type": "application/json" },
    });
    expect(res.status()).toBe(400);
  });

  test("subscribe API rejects invalid email", async ({ request }) => {
    const res = await request.post("/api/newsletter/subscribe", {
      data: { email: "not-an-email" },
      headers: { "Content-Type": "application/json" },
    });
    expect(res.status()).toBe(400);
  });

  test("subscribe API rejects missing email field", async ({ request }) => {
    const res = await request.post("/api/newsletter/subscribe", {
      data: {},
      headers: { "Content-Type": "application/json" },
    });
    expect(res.status()).toBe(400);
  });

  test("blog page subscribe form submits with valid email", async ({ page }) => {
    await page.goto("/blog", { waitUntil: "load" });

    const form = page.getByRole("region", { name: "Subscribe to the newsletter" });
    const emailInput = form.getByRole("textbox", { name: "Email address" });
    await expect(emailInput).toBeVisible();

    const testEmail = `e2e-blog-${Date.now()}@example.com`;
    await emailInput.fill(testEmail);

    const subscribeBtn = form.getByRole("button", { name: "Subscribe" });
    await expect(subscribeBtn).toBeEnabled();
    await subscribeBtn.click();
  });
});

test.describe("Newsletter Unsubscribe", () => {
  test("unsubscribe API requires token", async ({ request }) => {
    const res = await request.post("/api/newsletter/unsubscribe", {
      data: {},
      headers: { "Content-Type": "application/json" },
    });
    expect(res.status()).toBe(400);
  });

  test("unsubscribe API rejects empty token", async ({ request }) => {
    const res = await request.post("/api/newsletter/unsubscribe", {
      data: { token: "" },
      headers: { "Content-Type": "application/json" },
    });
    expect(res.status()).toBe(400);
  });

  test("unsubscribe API rejects invalid token", async ({ request }) => {
    const res = await request.post("/api/newsletter/unsubscribe", {
      data: { token: "invalid-token" },
      headers: { "Content-Type": "application/json" },
    });
    expect([400, 404]).toContain(res.status());
  });
});
