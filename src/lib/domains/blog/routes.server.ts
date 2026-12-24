import {
  bulkActionSchema,
  createPostSchema,
  createSectionSchema,
  createSeriesSchema,
  createTagSchema,
  linkPreviewSchema,
  updatePostSchema,
  updateSectionSchema,
  updateSeriesSchema,
  updateTagSchema,
} from "#lib/domains/blog/contract.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import type { ApiApp } from "#lib/server/http/define-route.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { LONG_TIMEOUT_MS } from "#lib/server/http/route-meta.server.ts";

import { changePost, changePosts, type PostAction } from "./lifecycle.server.ts";
import { linkPreview } from "./link-preview.server.ts";
import { createPost, listPosts, livePost, postContent, updatePost } from "./posts.server.ts";
import { listRevisions, restoreRevision } from "./revisions.server.ts";
import { blogRoutes, paramOf, parse, userOf } from "./route.server.ts";
import { searchBlog } from "./service.server.ts";
import * as taxonomy from "./taxonomy.server.ts";

const MUTATE: [string, number] = ["blog-mutate", 20];
const mutate = { limit: MUTATE };
const done = { success: true };
const created = (body: unknown) => Response.json(body, { status: 201 });

function mountTags(app: ApiApp, { db }: Deps): void {
  const route = blogRoutes(app);
  route("GET", "/tags", "tags.list", () => ({ tags: taxonomy.listTags(db) }));
  route(
    "POST",
    "/tags",
    "tags.create",
    (c) => created(taxonomy.createTag(db, userOf(c), parse(createTagSchema, c.body).name)),
    mutate,
  );
  route(
    "PATCH",
    "/tags/:id",
    "tags.update",
    (c) => {
      taxonomy.updateTag(db, userOf(c), paramOf(c, "id"), parse(updateTagSchema, c.body).name);
      return done;
    },
    mutate,
  );
  route(
    "DELETE",
    "/tags/:id",
    "tags.delete",
    (c) => {
      taxonomy.deleteTag(db, userOf(c), paramOf(c, "id"));
      return done;
    },
    mutate,
  );
}

function mountSeries(app: ApiApp, { db }: Deps): void {
  const route = blogRoutes(app);
  route("GET", "/series", "series.list", () => ({ series: taxonomy.listSeries(db) }));
  route(
    "POST",
    "/series",
    "series.create",
    (c) => created(taxonomy.createSeries(db, userOf(c), parse(createSeriesSchema, c.body))),
    mutate,
  );
  route(
    "PATCH",
    "/series/:id",
    "series.update",
    (c) => {
      taxonomy.updateSeries(db, userOf(c), paramOf(c, "id"), parse(updateSeriesSchema, c.body));
      return done;
    },
    mutate,
  );
  route(
    "DELETE",
    "/series/:id",
    "series.delete",
    (c) => {
      taxonomy.deleteSeries(db, userOf(c), paramOf(c, "id"));
      return done;
    },
    mutate,
  );
}

function mountSections(app: ApiApp, { db }: Deps): void {
  const route = blogRoutes(app);
  route("GET", "/sections", "sections.list", () => ({ sections: taxonomy.listSections(db) }));
  route(
    "POST",
    "/sections",
    "sections.create",
    (c) => created(taxonomy.createSection(db, userOf(c), parse(createSectionSchema, c.body))),
    mutate,
  );
  route(
    "PATCH",
    "/sections/:id",
    "sections.update",
    (c) => {
      taxonomy.updateSection(db, userOf(c), paramOf(c, "id"), parse(updateSectionSchema, c.body));
      return done;
    },
    mutate,
  );
  route(
    "DELETE",
    "/sections/:id",
    "sections.delete",
    (c) => {
      taxonomy.deleteSection(db, userOf(c), paramOf(c, "id"));
      return done;
    },
    mutate,
  );
}

function mountPosts(app: ApiApp, { db, search }: Deps): void {
  const route = blogRoutes(app);
  route("GET", "/search", "search", async ({ query }) => ({
    results: await searchBlog(search, query["q"]?.trim() ?? ""),
  }));
  route("GET", "/:id/content", "content", (c) => ({ post: postContent(db, paramOf(c, "id")) }));
  route("GET", "", "list", ({ query }) => {
    const { page } = parsePagination({ page: query["page"] ?? null });
    const q = query["q"]?.trim();
    return listPosts(db, {
      page,
      sort: query["sort"] ?? "createdAt:desc",
      status: query["status"] ?? "",
      ...(q ? { q } : {}),
    });
  });
  const create = { limit: ["blog-create", 50] as [string, number] };
  route(
    "POST",
    "",
    "create",
    async (c) => created(await createPost(db, userOf(c), parse(createPostSchema, c.body))),
    create,
  );
  route("GET", "/:id", "read", (c) => ({ post: livePost(db, paramOf(c, "id")) }));
  route(
    "PATCH",
    "/:id",
    "update",
    async (c) => {
      const versions = await updatePost(db, userOf(c), paramOf(c, "id"), parse(updatePostSchema, c.body));
      return { ...done, ...versions };
    },
    mutate,
  );
}

function mountLifecycle(app: ApiApp, { db }: Deps): void {
  const route = blogRoutes(app);
  const act = (action: PostAction) => async (c: Parameters<Parameters<typeof route>[3]>[0]) => {
    const versions = await changePost(db, userOf(c), paramOf(c, "id"), action);
    return { ...done, ...versions };
  };
  route("DELETE", "/:id", "delete", act("delete"), mutate);
  route("POST", "/:id/publish", "publish", act("publish"), mutate);
  route("POST", "/:id/unpublish", "unpublish", act("unpublish"), mutate);
  route("POST", "/:id/archive", "archive", act("archive"), mutate);
  route("POST", "/:id/restore", "restore", act("restore"), { ...mutate, timeoutMs: LONG_TIMEOUT_MS });
  route(
    "POST",
    "/bulk-delete",
    "bulk-delete",
    async (c) => {
      const { ids } = parse(bulkActionSchema, c.body);
      return { deleted: await changePosts(db, userOf(c), ids, "delete"), success: true };
    },
    mutate,
  );
  route(
    "POST",
    "/bulk-archive",
    "bulk-archive",
    async (c) => {
      const { ids } = parse(bulkActionSchema, c.body);
      return { archived: await changePosts(db, userOf(c), ids, "archive"), success: true };
    },
    mutate,
  );
  route("GET", "/:id/revisions", "revisions.list", (c) => {
    const { page } = parsePagination({ page: c.query["page"] ?? null });
    return { revisions: listRevisions(db, paramOf(c, "id"), page) };
  });
  route(
    "POST",
    "/:id/revisions/:revId/restore",
    "revisions.restore",
    async (c) => {
      await restoreRevision(db, userOf(c), paramOf(c, "id"), paramOf(c, "revId"));
      return done;
    },
    { ...mutate, timeoutMs: LONG_TIMEOUT_MS },
  );
  route("POST", "/link-preview", "link-preview", (c) => linkPreview(parse(linkPreviewSchema, c.body).url), {
    limit: ["link-preview", 30],
  });
}

export function mount(app: ApiApp, deps: Deps): ApiApp {
  mountPosts(app, deps);
  mountLifecycle(app, deps);
  mountTags(app, deps);
  mountSeries(app, deps);
  mountSections(app, deps);
  return app;
}
