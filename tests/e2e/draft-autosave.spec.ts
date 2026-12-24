import { expect, test, type Page } from "./html-capture";

import { loginAsAdmin } from "./helpers/auth";

const AUTOSAVE_TIMEOUT = 15_000;
const CONFLICT = "This post changed since you opened it";

async function createDraft(page: Page): Promise<string> {
  const slug = `autosave-${Date.now()}`;
  const response = await page.request.post("/api/blog", {
    data: { contentBody: "Server text", slug, title: "Autosave" },
  });
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { id: string }).id;
}

async function typeAtEnd(page: Page, text: string): Promise<void> {
  await page.locator(".ProseMirror > p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.type(text);
}

async function waitForDraft(page: Page, id: string, text: string): Promise<void> {
  await page.waitForFunction(
    ([key, wanted]) => localStorage.getItem(key)?.includes(wanted) ?? false,
    [`vibekit-draft-${id}`, text] as const,
    { timeout: AUTOSAVE_TIMEOUT },
  );
}

test.describe("article autosave", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test("keeps the text of a new post across a reload", async ({ page }) => {
    await page.goto("/admin/blog/new");
    await page.evaluate(() => localStorage.removeItem("vibekit-draft-new-post"));
    await page.reload();
    await typeAtEnd(page, "Unsaved words");
    await waitForDraft(page, "new-post", "Unsaved words");

    await page.reload();

    await expect(page.locator(".ProseMirror")).toContainText("Unsaved words");
    await page.evaluate(() => localStorage.removeItem("vibekit-draft-new-post"));
  });

  test("restores a draft of an unchanged post but not of a post saved since", async ({ page }) => {
    const id = await createDraft(page);
    await page.goto(`/admin/blog/${id}/edit`);
    await typeAtEnd(page, " plus local words");
    await waitForDraft(page, id, "plus local words");
    await page.reload();
    await expect(page.locator(".ProseMirror")).toContainText("plus local words");

    const saved = await page.request.patch(`/api/blog/${id}`, { data: { contentBody: "Newer server text" } });
    expect(saved.ok()).toBe(true);
    await page.reload();

    await expect(page.locator(".ProseMirror")).toContainText("Newer server text");
    await expect(page.locator(".ProseMirror")).not.toContainText("plus local words");
  });

  test("refuses the save of a tab that is behind", async ({ context, page }) => {
    const id = await createDraft(page);
    const other = await context.newPage();
    await page.goto(`/admin/blog/${id}/edit`);
    await other.goto(`/admin/blog/${id}/edit`);
    const save = async (tab: Page, title: string) => {
      await tab.getByLabel("Title", { exact: true }).fill(title);
      const answered = tab.waitForResponse((response) => response.request().method() === "PATCH");
      await tab.getByRole("button", { name: "Save Changes" }).click();
      return (await answered).status();
    };

    expect(await save(page, "First tab")).toBe(200);
    expect(await save(other, "Second tab")).toBe(409);

    await expect(other.getByText(CONFLICT)).toBeVisible();
    await other.close();
  });
});
