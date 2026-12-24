import { beforeAll, describe, expect, it } from "bun:test";
import { compile } from "@tailwindcss/node";

import { serverRenderer, type ServerRender } from "#root/tests/helpers/ssr.ts";

const root = Bun.fileURLToPath(import.meta.resolve("#root/package.json")).replace(/package\.json$/, "");
const auth = { user: { name: "Ann", email: "ann@example.com", role: "user" } };

let layout: ServerRender;
let feed: ServerRender;
let styles: string;

beforeAll(async () => {
  layout = await serverRenderer("#src/routes/(app)/+layout.svelte");
  feed = await serverRenderer("#lib/domains/blog/post-feed.svelte");
  const sheet: { default: string } = await import(`${root}src/app.css`, { with: { type: "text" } });
  const compiler = await compile(sheet.default, { base: `${root}src`, onDependency: () => {} });
  styles = compiler.build(["sr-only"]);
}, 60_000);

const shell = () => layout({ props: { data: {}, children: () => {} }, context: [["auth", auth]] });

function tags(html: string, name: string): string[] {
  return html.match(new RegExp(`<${name}\\b[^>]*>`, "g")) ?? [];
}

describe("application stylesheet", () => {
  it.each(["animation-duration", "transition-duration"])(
    "cuts %s for people who ask for reduced motion",
    (property) => {
      const everything = /@media \(prefers-reduced-motion: reduce\) \{\s*\*,[^}]*\}/.exec(styles)?.[0] ?? "";
      expect(everything).toContain(`${property}: 0.01ms`);
    },
  );

  it("draws focus outlines in the ring colour", () => {
    expect(styles).toMatch(/\*\s*\{[^}]*outline-color: var\(--ring\)/);
  });

  it("hides screen reader text from view", () => {
    expect(styles).toMatch(/\.sr-only\s*\{[^}]*position: absolute;[^}]*clip-path|\.sr-only\s*\{[^}]*clip:/);
  });
});

describe("application shell landmarks", () => {
  it("has labelled navigation", () => {
    expect(tags(shell(), "nav").some((tag) => tag.includes('aria-label="Main"'))).toBe(true);
  });

  it("has a header, a sidebar and one main region", () => {
    const html = shell();
    expect(tags(html, "header").length).toBeGreaterThan(0);
    expect(html).toContain('data-slot="sidebar"');
    expect(tags(html, "main")).toHaveLength(1);
  });

  it("starts with a skip link to the main region", () => {
    const html = shell();
    expect(html).toMatch(/<a href="#app-content"[^>]*>Skip to content<\/a>/);
    expect(tags(html, "main")[0]).toContain('id="app-content"');
  });

  it("names the menu button", () => {
    expect(shell()).toContain("Open menu");
    expect(shell()).toContain("Collapse menu");
  });

  it("names the search button on every screen width", () => {
    const button = (shell().match(/<button\b(?:(?!<\/button>)[\s\S])*<\/button>/g) ?? []).find((markup) =>
      markup.includes("Search..."),
    );
    expect(button).toBeDefined();
    const labelled = /^<button[^>]*aria-label=/.test(button ?? "");
    const hiddenOnSmallScreens = /<span class="[^"]*\bhidden\b[^"]*">Search\.\.\./.test(button ?? "");
    expect(labelled || !hiddenOnSmallScreens).toBe(true);
  });
});

describe("blog listing images", () => {
  const post = { title: "Hello", slug: "hello", excerpt: "e", publishedAt: 1, coverImageUrl: "/c.png" };

  it("describes a cover image with the post title and loads it lazily", () => {
    const image = tags(feed({ props: { posts: [post], empty: "none" } }), "img")[0] ?? "";
    expect(image).toContain('alt="Hello"');
    expect(image).toContain('loading="lazy"');
  });
});
