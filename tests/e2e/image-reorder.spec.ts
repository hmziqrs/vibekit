import { expect, test, type Page } from "./html-capture";

import { loginAsAdmin } from "./helpers/auth";
import { DRAG_POST } from "./helpers/content";

async function openDragPost(page: Page): Promise<void> {
  const listed = await page.request.get(`/api/blog?q=${DRAG_POST.slug}`);
  expect(listed.status()).toBe(200);
  const { posts } = (await listed.json()) as { posts: { id: string; slug: string }[] };
  const post = posts.find((candidate) => candidate.slug === DRAG_POST.slug);
  expect(post).toBeDefined();
  await page.goto(`/admin/blog/${post?.id}/edit`);
}

test.describe("image reorder in article editor", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test("drag handle is visible on figure images in editor", async ({ page }) => {
    await openDragPost(page);
    await page.waitForSelector(".ProseMirror");

    const figures = page.locator(".figure-image-nodeview");
    await expect(figures).toHaveCount(3);

    const dragButtons = page.locator('[title="Drag to reorder image"]');
    await expect(dragButtons).toHaveCount(3);
  });

  test("drag handle becomes visible on hover", async ({ page }) => {
    await openDragPost(page);
    await page.waitForSelector(".ProseMirror");

    const firstFigure = page.locator(".figure-image-nodeview").first();
    const dragButton = firstFigure.locator('[title="Drag to reorder image"]');

    await firstFigure.hover();

    await expect(dragButton).toBeAttached();
  });

  test("drop line indicator appears during dragover", async ({ page }) => {
    await openDragPost(page);
    await page.waitForSelector(".ProseMirror");

    await page.setViewportSize({ width: 1280, height: 2000 });

    const hasDropLine = await page.evaluate(() => {
      const DRAG_MIME = "application/x-figure-image-pos";
      const pmEl = document.querySelector(".ProseMirror");
      if (!pmEl) return false;

      const dt = new DataTransfer();
      dt.setData(DRAG_MIME, "5");

      const figures = document.querySelectorAll(".figure-image-nodeview");
      const second = figures[1];
      if (!second) return false;

      const secondRect = second.getBoundingClientRect();
      const event = new DragEvent("dragover", {
        bubbles: true,
        cancelable: true,
        clientX: secondRect.x + secondRect.width / 2,
        clientY: secondRect.bottom + 20,
        dataTransfer: dt,
      });

      pmEl.dispatchEvent(event);

      return Boolean(document.querySelector(".figure-drop-line"));
    });

    expect(hasDropLine).toBe(true);
  });

  test("drop line is removed on dragleave", async ({ page }) => {
    await openDragPost(page);
    await page.waitForSelector(".ProseMirror");

    await page.setViewportSize({ width: 1280, height: 2000 });

    const lineRemoved = await page.evaluate(() => {
      const DRAG_MIME = "application/x-figure-image-pos";
      const pmEl = document.querySelector(".ProseMirror");
      if (!pmEl) return false;

      const dt = new DataTransfer();
      dt.setData(DRAG_MIME, "5");

      const figures = document.querySelectorAll(".figure-image-nodeview");
      const second = figures[1];
      if (!second) return false;

      const secondRect = second.getBoundingClientRect();
      pmEl.dispatchEvent(
        new DragEvent("dragover", {
          bubbles: true,
          cancelable: true,
          clientX: secondRect.x + secondRect.width / 2,
          clientY: secondRect.bottom + 20,
          dataTransfer: dt,
        }),
      );

      if (!document.querySelector(".figure-drop-line")) return false;

      pmEl.dispatchEvent(new DragEvent("dragleave", { bubbles: true, cancelable: true }));

      return !document.querySelector(".figure-drop-line");
    });

    expect(lineRemoved).toBe(true);
  });
});
