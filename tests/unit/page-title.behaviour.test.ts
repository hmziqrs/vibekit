import { describe, expect, it } from "bun:test";

import { adminNav, workspaceNav } from "#lib/app/nav.ts";
import { pageTitle } from "#lib/app/page-title.ts";

describe("app page titles", () => {
  it.each([
    ["/app/dashboard", "Dashboard"],
    ["/app/items/abc/edit", "Items"],
    ["/app/settings", "Settings"],
    ["/app/settings/api-keys", "API Keys"],
    ["/app/settings/billing", "Billing & Subscription"],
    ["/ur/app/items", "Items"],
  ])("names %s after its section", (path, title) => {
    expect(pageTitle(workspaceNav(null), path)).toBe(title);
  });

  it.each([
    ["/admin/users/abc", "Users"],
    ["/admin/newsletter", "Newsletter"],
  ])("names %s after its section", (path, title) => {
    expect(pageTitle(adminNav(), path)).toBe(title);
  });

  it("has a title for every app and admin page", async () => {
    const nav = [...workspaceNav({ role: "admin" }), ...adminNav()];
    const untitled: string[] = [];
    for await (const file of new Bun.Glob("src/routes/{(app),(admin)}/**/+page.svelte").scan()) {
      const path = file.replace(/^src\/routes\/\([a-z]+\)/, "").replace("/+page.svelte", "");
      if (!pageTitle(nav, path)) untitled.push(path);
    }
    expect(untitled).toEqual([]);
  });
});
