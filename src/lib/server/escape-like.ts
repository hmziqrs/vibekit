import { sql, type AnyColumn, type SQL } from "drizzle-orm";

export const escapeLike = (s: string) => s.replace(/[\\%_]/g, String.raw`\$&`);

export const likeContains = (column: AnyColumn, term: string): SQL =>
  sql`${column} like ${`%${escapeLike(term)}%`} escape '\\'`;
