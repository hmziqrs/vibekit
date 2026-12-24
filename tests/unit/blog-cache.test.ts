import { beforeEach, describe, expect, it, setSystemTime } from "bun:test";

import { clearBlogCache, purgeBlogCache, serveBlogCached } from "#lib/server/blog-cache.server.ts";

let renders = 0;
const render = () => Promise.resolve(new Response(`render ${++renders}`));
const get = async (path: string, headers: Record<string, string> = {}, locale = "en") => {
  const response = await serveBlogCached(new Request(`http://localhost${path}`, { headers }), locale, render);
  return response.text();
};

beforeEach(() => {
  renders = 0;
  clearBlogCache();
  setSystemTime();
});

describe("blog cache", () => {
  it("keys on pathname, locale, q, tag and page", async () => {
    expect(await get("/blog?page=2&utm=a")).toBe("render 1");
    expect(await get("/blog?utm=b&page=2")).toBe("render 1");
    expect(await get("/blog?page=3")).toBe("render 2");
    expect(await get("/ur/blog?page=2", {}, "ur")).toBe("render 3");
  });

  it("bypasses sessions and other paths", async () => {
    await get("/blog");
    expect(await get("/blog", { cookie: "better-auth.session_token=x" })).toBe("render 2");
    expect(await get("/pricing")).toBe("render 3");
    expect(await get("/pricing")).toBe("render 4");
  });

  it("purges /blog and one post only", async () => {
    await get("/blog");
    await get("/blog/first");
    await get("/blog/second");
    purgeBlogCache("first");
    expect(await get("/blog")).toBe("render 4");
    expect(await get("/blog/first")).toBe("render 5");
    expect(await get("/blog/second")).toBe("render 3");
  });

  it("serves stale once while revalidating, then expires", async () => {
    const start = Date.now();
    await get("/blog");
    setSystemTime(new Date(start + 3_630_000));
    expect(await get("/blog")).toBe("render 1");
    await Bun.sleep(5);
    expect(await get("/blog")).toBe("render 2");
    setSystemTime(new Date(start + 3 * 3_700_000));
    expect(await get("/blog")).toBe("render 3");
  });

  it("evicts the least recently used entry after 500", async () => {
    await get("/blog/keep");
    for (let index = 0; index < 500; index++) await get(`/blog/post-${index}`);
    expect(await get("/blog/post-499")).toBe("render 501");
    expect(await get("/blog/keep")).toBe("render 502");
  });
});
