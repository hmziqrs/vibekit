import { beforeEach, describe, expect, it } from "bun:test";

import { clearBlogCache, serveBlogCached } from "#lib/server/blog-cache.server.ts";

let renders = 0;
const render = () => Promise.resolve(new Response(`render ${++renders}`));
const get = async (path: string, locale = "en") =>
  (await serveBlogCached(new Request(`http://localhost${path}`), locale, render)).text();

beforeEach(() => {
  renders = 0;
  clearBlogCache();
});

describe("purging after a post changes", () => {
  it.each([
    "/blog",
    "/blog/feed.xml",
    "/blog/first",
    "/blog/tag/sea",
    "/blog/section/news",
    "/blog/series/tides",
    "/blog/author/ada",
  ])("renders %s again", async (path) => {
    const before = await get(path);
    const urdu = await get(`/ur${path}`, "ur");

    clearBlogCache();

    expect(await get(path)).not.toBe(before);
    expect(await get(`/ur${path}`, "ur")).not.toBe(urdu);
  });
});
