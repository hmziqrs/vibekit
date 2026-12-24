import { openDatabase, type Db } from "#lib/server/db/client.server.ts";
import { createQueuedEmailClient } from "#lib/server/email/queued-client.server.ts";
import { readEnv, type Env } from "#lib/server/env.server.ts";
import { configureWebPush } from "#lib/server/push.ts";
import { createSqliteSearchAdapter } from "#lib/server/search/adapter-sqlite.ts";
import type { SearchAdapter } from "#lib/server/search/types.ts";
import type { EmailClient, RuntimeEnv, StorageClient } from "#lib/server/services/types.ts";
import { createFsBlobStore } from "#lib/server/storage/fs-blob.server.ts";
import { createS3BlobStore } from "#lib/server/storage/s3-blob.server.ts";

export interface Deps {
  db: Db;
  search: SearchAdapter;
  storage: StorageClient;
  email: EmailClient;
  env: RuntimeEnv;
}

let cached: Deps | undefined;

function createStorage(env: Env): StorageClient {
  return env.s3 ? createS3BlobStore(env.s3) : createFsBlobStore(env.uploadDir);
}

export function createDeps(): Deps {
  if (cached) return cached;
  const env = readEnv(Bun.env);
  const { db } = openDatabase(env.databasePath);
  if (env.vapid) configureWebPush(env.vapid.publicKey, env.vapid.privateKey, env.vapid.subject);
  cached = {
    db,
    search: createSqliteSearchAdapter(db),
    storage: createStorage(env),
    email: createQueuedEmailClient(db),
    env,
  };
  return cached;
}
