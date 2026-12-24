import { user } from "#lib/server/db/tables/index.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { and, eq, isNull } from "drizzle-orm";

function slugifyName(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "author"
  );
}

export async function ensureProfileSlug(db: Db, userId: string): Promise<void> {
  const author = db
    .select({
      displayName: user.displayName,
      name: user.name,
      profileSlug: user.profileSlug,
    })
    .from(user)
    .where(eq(user.id, userId))
    .get();

  if (!author || author.profileSlug) return;

  const base = slugifyName(author.displayName ?? author.name);

  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = attempt === 0 ? base : `${base}-${attempt}`;

    const clash = db.select({ id: user.id }).from(user).where(eq(user.profileSlug, candidate)).get();
    if (clash) continue;

    try {
      await db
        .update(user)
        .set({ profileSlug: candidate })
        .where(and(eq(user.id, userId), isNull(user.profileSlug)));
      return;
    } catch (error) {
      if (String(error).includes("UNIQUE constraint") && attempt < 49) continue;
      throw error;
    }
  }
}
