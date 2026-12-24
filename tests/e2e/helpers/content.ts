import type { APIRequestContext } from "../html-capture";
import { forwardedAddress } from "./address";

export const CODE_POST = { slug: "code-test", title: "Code Highlighting Test" };
export const RELATED_POST = { slug: "lifecycle-related", title: "Lifecycle Related" };
export const UNTAGGED_POST = { slug: "lifecycle-untagged", title: "Lifecycle Untagged" };
export const DRAG_POST = { slug: "drag-test-post", title: "Drag Reorder Test" };
export const SERIES = { name: "E2E Series", slug: "e2e-series" };

const figureDocument = JSON.stringify({
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Images to reorder." }] },
    ...[1, 2, 3].map((n) => ({
      type: "figureImage",
      attrs: { alt: `Figure ${n}`, caption: `Figure ${n}`, src: `/icon-192.png?i=${n}` },
    })),
  ],
});

async function create(
  client: APIRequestContext,
  path: string,
  data: object,
  headers?: Record<string, string>,
): Promise<string> {
  const response = await client.post(path, headers ? { data, headers } : { data });
  if (!response.ok()) throw new Error(`POST ${path} answered ${response.status()}: ${await response.text()}`);
  return ((await response.json()) as { id: string }).id;
}

const POSTS_PAST_ONE_PAGE = 21;

export async function fillPastOnePage(client: APIRequestContext): Promise<string[]> {
  const listed = await client.get("/api/blog");
  const { total } = (await listed.json()) as { total: number };
  const count = Math.max(0, POSTS_PAST_ONE_PAGE - total);
  const ids: string[] = [];
  for (let draft = 0; draft < count; draft++) {
    const stamp = `${Date.now()}-${draft}`;
    ids.push(
      await create(
        client,
        "/api/blog",
        { contentBody: "Pagination filler.", slug: `pagination-${stamp}`, title: `Pagination ${stamp}` },
        { "x-forwarded-for": forwardedAddress() },
      ),
    );
  }
  return ids;
}

export async function seedContent(client: APIRequestContext): Promise<void> {
  const tagId = await create(client, "/api/blog/tags", { name: "code" });
  const seriesId = await create(client, "/api/blog/series", SERIES);
  const published = { status: "published" };
  await create(client, "/api/blog", {
    ...published,
    ...CODE_POST,
    contentBody: "## Highlight\n\nSyntax highlight for code blocks.\n\n```ts\nconst answer = 42;\n```",
    seriesIds: [{ id: seriesId, sortOrder: 0 }],
    tagIds: [tagId],
  });
  await create(client, "/api/blog", {
    ...published,
    ...RELATED_POST,
    contentBody: "A second post about code.",
    seriesIds: [{ id: seriesId, sortOrder: 1 }],
    tagIds: [tagId],
  });
  await create(client, "/api/blog", { ...published, ...UNTAGGED_POST, contentBody: "A post without tags." });
  await create(client, "/api/blog", { ...DRAG_POST, contentBody: figureDocument, status: "draft" });
}
