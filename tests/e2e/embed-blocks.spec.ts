import { expect, test, type Page } from "./html-capture";

import { loginAsAdmin } from "./helpers/auth";
import { DRAG_POST } from "./helpers/content";

async function apiPost<T = unknown>(page: Page, url: string, data: unknown): Promise<{ body: T; status: number }> {
  const result = await page.evaluate(
    async ({ target, payload }) => {
      const res = await fetch(target, {
        body: JSON.stringify(payload),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      let body: unknown = null;
      try {
        body = await res.json();
      } catch {}
      return { body, status: res.status };
    },
    { payload: data, target: url },
  );
  return result as { body: T; status: number };
}

test.describe("link-preview API endpoint", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test("returns OG metadata for a page", async ({ page }) => {
    const { body, status } = await apiPost<{
      description?: string;
      image?: string;
      siteName?: string;
      title?: string;
    }>(page, "/api/blog/link-preview", { url: "https://github.com" });

    expect(status).toBe(200);
    expect(body.title).toBe("Fixture repository host");
  });

  test("returns title for a YouTube video URL via oEmbed", async ({ page }) => {
    const { body, status } = await apiPost<{
      description?: string;
      embedHtml?: string;
      image?: string;
      title?: string;
    }>(page, "/api/blog/link-preview", {
      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    });

    expect(status).toBe(200);
    expect(body.title).toBe("Fixture YouTube video");
  });

  test("returns metadata for a Vimeo video URL", async ({ page }) => {
    const { body, status } = await apiPost<{
      description?: string;
      image?: string;
      title?: string;
    }>(page, "/api/blog/link-preview", {
      url: "https://vimeo.com/824804225",
    });

    expect(status).toBe(200);
    expect(body.title).toBe("Fixture Vimeo video");
  });

  test("rejects invalid URL", async ({ page }) => {
    const { status } = await apiPost(page, "/api/blog/link-preview", {
      url: "not-a-valid-url",
    });
    expect(status).toBe(400);
  });

  test("rejects empty URL", async ({ page }) => {
    const { status } = await apiPost(page, "/api/blog/link-preview", { url: "" });
    expect(status).toBe(400);
  });

  test("rejects localhost URLs (SSRF protection)", async ({ page }) => {
    const { status } = await apiPost(page, "/api/blog/link-preview", {
      url: "http://localhost:8787",
    });
    expect(status).toBe(400);
  });

  test("rejects private IP URLs (SSRF protection)", async ({ page }) => {
    const { status } = await apiPost(page, "/api/blog/link-preview", {
      url: "http://192.168.1.1",
    });
    expect(status).toBe(400);
  });

  test("rejects 127.0.0.1 URLs (SSRF protection)", async ({ page }) => {
    const { status } = await apiPost(page, "/api/blog/link-preview", {
      url: "http://127.0.0.1",
    });
    expect(status).toBe(400);
  });

  test("rejects cloud metadata URL (SSRF protection)", async ({ page }) => {
    const { status } = await apiPost(page, "/api/blog/link-preview", {
      url: "http://169.254.169.254/latest/meta-data/",
    });
    expect(status).toBe(400);
  });

  test("rejects unauthenticated requests", async ({ request }) => {
    const res = await request.fetch("/api/blog/link-preview", {
      data: { url: "https://example.com" },
      method: "POST",
    });
    expect(res.status()).toBeGreaterThanOrEqual(400);
  });
});

test.describe("embed blocks in article editor", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test("blog editor page loads with ProseMirror editor", async ({ page }) => {
    await page.goto("/admin/blog", { waitUntil: "load" });
    const editLink = page.getByRole("link", { exact: true, name: "Edit" }).first();
    await expect(editLink).toBeVisible({ timeout: 15_000 });
    await editLink.click();
    await page.waitForURL(/\/admin\/blog\/.*\/edit/, { timeout: 15_000 });
    await page.waitForLoadState("load");

    const editor = page.locator(".ProseMirror");
    await expect(editor).toBeVisible({ timeout: 15_000 });
  });

  test("slash command menu triggers in the editor", async ({ page }) => {
    const listed = await page.request.get(`/api/blog?q=${DRAG_POST.slug}`);
    expect(listed.status()).toBe(200);
    const { posts } = (await listed.json()) as { posts: { id: string; slug: string }[] };
    const post = posts.find((candidate) => candidate.slug === DRAG_POST.slug);
    expect(post).toBeDefined();
    await page.goto(`/admin/blog/${post?.id}/edit`);

    await page.locator(".ProseMirror > p").first().click();
    await page.keyboard.press("Enter");
    await page.keyboard.type("/");

    await expect(page.getByRole("listbox").getByRole("option", { name: /Heading 2/ })).toBeVisible();
  });
});
