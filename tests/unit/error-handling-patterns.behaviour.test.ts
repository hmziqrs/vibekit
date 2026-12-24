import { beforeEach, describe, expect, it, mock } from "bun:test";

const upstream = mock((_url: string) => Promise.resolve(new Response()));
await mock.module("#lib/server/http/safe-fetch.server.ts", () => ({ safeFetch: upstream }));
const { linkPreview } = await import("#lib/domains/blog/link-preview.server.ts");

beforeEach(() => {
  upstream.mockClear();
});

describe("non-ok upstream responses", () => {
  it("answers 502 when the page itself is not ok", async () => {
    upstream.mockImplementation(() => Promise.resolve(new Response("<title>Gone</title>", { status: 404 })));
    await expect(linkPreview("https://example.test/page")).rejects.toMatchObject({ status: 502 });
  });

  it("falls back to the page when the oEmbed endpoint is not ok", async () => {
    upstream.mockImplementation((url) =>
      Promise.resolve(
        url.includes("oembed")
          ? Response.json({ title: "Ignored" }, { status: 404 })
          : new Response("<title>Page</title>"),
      ),
    );
    expect(await linkPreview("https://vimeo.com/1")).toMatchObject({ title: "Page" });
    expect(upstream).toHaveBeenCalledTimes(2);
  });
});
