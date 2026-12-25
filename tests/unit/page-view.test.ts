import { describe, expect, it } from "bun:test";

import { pageViewOf } from "#lib/page-view.ts";

const visit = (routeId: string | null, href: string, referrer = "") =>
  pageViewOf({ referrer, routeId, title: "Title", url: new URL(href, "https://vibekit.test") });

describe("page views sent to analytics", () => {
  it("reports a public page by its own address", () => {
    expect(visit("/(blog)/blog/[slug]", "/ur/blog/hello")).toEqual({
      page_location: "https://vibekit.test/ur/blog/hello",
      page_path: "/ur/blog/hello",
      page_referrer: "",
      page_title: "Title",
    });
  });

  it("drops tokens and every other query value except campaign tags", () => {
    const view = visit("/(auth)/reset-password", "/reset-password?token=secret&utm_source=mail");
    expect(view.page_location).toBe("https://vibekit.test/reset-password?utm_source=mail");
    expect(JSON.stringify(view)).not.toContain("secret");
  });

  it("hides record ids and titles on signed-in pages", () => {
    const view = visit("/(app)/app/organizations/[id]/teams/[teamId]", "/app/organizations/o1/teams/t1");
    expect(view.page_path).toBe("/app/organizations/[id]/teams/[teamId]");
    expect(view.page_title).toBe("/app/organizations/[id]/teams/[teamId]");
    expect(view.page_location).not.toContain("o1");
  });

  it("reports an unknown address only as a 404", () => {
    expect(visit(null, "/someone@example.org?x=1").page_location).toBe("https://vibekit.test/404");
  });

  it.each([
    ["https://news.example/item?id=1", "https://news.example"],
    ["https://vibekit.test/reset-password?token=secret", ""],
    ["", ""],
  ])("shortens the referrer %p to %p", (referrer, expected) => {
    expect(visit("/(public)", "/", referrer).page_referrer).toBe(expected);
  });
});
