import type { Db } from "#lib/server/db/client.server.ts";
import { createLogger } from "#lib/server/logger.ts";
import { indexBlogPost } from "#lib/server/search/indexer.ts";

const logger = createLogger("blog");

export async function reindexPosts(db: Db, ids: string[]): Promise<void> {
  await Promise.all(
    ids.map((id) =>
      indexBlogPost(db, id).catch((error: unknown) => logger.error("Search index failed", { error, postId: id })),
    ),
  );
}
