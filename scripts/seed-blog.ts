import { openDatabase } from "#lib/server/db/client.server.ts";
import { deindexEntity, indexBlogPost } from "#lib/server/search/indexer.ts";
import { uuid } from "#lib/server/uuid.ts";
import { sql } from "drizzle-orm";

const mode = process.argv[2];
if (mode !== "seed" && mode !== "clean") process.exit(1);
const email = "seed@vibekit.local";
const slug = "getting-started-with-sveltekit-2";
const now = "cast(unixepoch('subsecond') * 1000 as integer)";
const postId = uuid();
const tagId = uuid();
const { db, close } = openDatabase(process.env["DATABASE_PATH"] ?? "data/vibekit.db");
const run = (s: string) => db.run(sql.raw(s));

const replaced = db.all<{ id: string }>(
  sql.raw(
    `SELECT id FROM blog_post WHERE slug = '${slug}' OR author_id IN (SELECT id FROM user WHERE email = '${email}')`,
  ),
);
for (const { id } of replaced) await deindexEntity(db, id, "blog_post");
run(`DELETE FROM blog_post_tag WHERE post_id IN (SELECT id FROM blog_post WHERE slug = '${slug}')`);
run(`DELETE FROM blog_post WHERE slug = '${slug}' OR author_id IN (SELECT id FROM user WHERE email = '${email}')`);
run(`DELETE FROM blog_tag WHERE slug = 'sveltekit'`);
run(`DELETE FROM user WHERE email = '${email}'`);

if (mode === "seed") {
  run(
    `INSERT INTO user (id, name, email, email_verified, created_at, updated_at, display_name, role, status) VALUES ('${uuid()}', 'Seed Author', '${email}', 1, ${now}, ${now}, 'Seed Author', 'admin', 'active')`,
  );
  run(`INSERT INTO blog_tag (id, name, slug, created_at) VALUES ('${tagId}', 'SvelteKit', 'sveltekit', ${now})`);
  run(
    `INSERT INTO blog_post (id, title, slug, excerpt, content_body, status, author_id, published_at, created_at, updated_at) VALUES ('${postId}', 'Getting Started with SvelteKit 2', '${slug}', 'Set up a SvelteKit 2 project on Bun.', '## Getting Started\n\nRun bun install, then bun run dev.', 'published', (SELECT id FROM user WHERE email = '${email}'), ${now}, ${now}, ${now})`,
  );
  run(`INSERT INTO blog_post_tag (post_id, tag_id) VALUES ('${postId}', '${tagId}')`);
  await indexBlogPost(db, postId);
}

close();
