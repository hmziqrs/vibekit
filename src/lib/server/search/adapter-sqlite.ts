import { transact, type Db, type Transaction } from "#lib/server/db/client.server.ts";
import { searchContent } from "#lib/server/db/tables/search.ts";
import { createLogger } from "#lib/server/logger.ts";
import { and, eq, sql, type SQL } from "drizzle-orm";

import type { SearchAdapter, SearchDocument, SearchResult } from "./types.ts";

const logger = createLogger("search");

export interface SearchWeights {
  content: number;
  entityType: number;
  metadata: number;
  title: number;
}

export const DEFAULT_WEIGHTS: SearchWeights = {
  content: 1,
  entityType: 0,
  metadata: 0.5,
  title: 10,
};

interface Row {
  entity_type: string;
  entity_id: string;
  title: string;
  content: string;
  metadata: string | null;
  rank: number;
}

function parseMetadata(value: string | null): Record<string, unknown> {
  if (!value) return {};
  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch (error) {
    logger.error("Failed to parse JSON in search adapter", { error });
    return {};
  }
}

function matchExpression(query: string): string | null {
  const terms = query.replaceAll("\0", " ").split(/\s+/).filter(Boolean);
  return terms.length > 0 ? terms.map((term) => `"${term.replaceAll('"', '""')}"*`).join(" ") : null;
}

function upsert(db: Db | Transaction, document: SearchDocument): void {
  const values = {
    title: document.title,
    content: document.content,
    metadata: JSON.stringify(document.metadata ?? {}),
    updatedAt: new Date(),
  };
  db.insert(searchContent)
    .values({ entityType: document.entityType, entityId: document.entityId, ...values })
    .onConflictDoUpdate({ target: [searchContent.entityType, searchContent.entityId], set: values })
    .run();
}

function typeFilter(entityTypes: string[] | undefined): SQL {
  if (!entityTypes?.length) return sql``;
  const list = sql.join(
    entityTypes.map((type) => sql`${type}`),
    sql`, `,
  );
  return sql`AND entity_type IN (${list})`;
}

export function createSqliteSearchAdapter(db: Db, weights?: Partial<SearchWeights>): SearchAdapter {
  const w = { ...DEFAULT_WEIGHTS, ...weights };

  return {
    delete(entityId, entityType) {
      db.delete(searchContent)
        .where(and(eq(searchContent.entityType, entityType), eq(searchContent.entityId, entityId)))
        .run();
      return Promise.resolve();
    },

    index(document) {
      upsert(db, document);
      return Promise.resolve();
    },

    replaceType(entityType, documents) {
      transact(db, (tx) => {
        tx.delete(searchContent).where(eq(searchContent.entityType, entityType)).run();
        for (const document of documents) upsert(tx, document);
      });
      return Promise.resolve();
    },

    search(query, options) {
      const match = matchExpression(query);
      if (!match) return Promise.resolve({ hits: [], total: 0 });
      const filter = typeFilter(options?.entityTypes);
      const rows = db.all<Row>(sql`
        SELECT entity_type, entity_id, title, content, metadata,
               bm25(search_index, ${w.entityType}, 0.0, ${w.title}, ${w.content}, ${w.metadata}) as rank
        FROM search_index
        WHERE search_index MATCH ${match}
        ${filter}
        ORDER BY rank
        LIMIT ${options?.limit ?? 20} OFFSET ${options?.offset ?? 0}
      `);
      const [count] = db.all<{ total: number }>(sql`
        SELECT COUNT(*) as total FROM search_index WHERE search_index MATCH ${match} ${filter}
      `);
      const hits: SearchResult[] = rows.map((row) => ({
        content: row.content,
        entityId: row.entity_id,
        entityType: row.entity_type,
        metadata: parseMetadata(row.metadata),
        score: -row.rank,
        title: row.title,
      }));
      return Promise.resolve({ hits, total: count?.total ?? 0 });
    },
  };
}
