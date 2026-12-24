import type { Db } from "#lib/server/db/client.server.ts";
import type { Env } from "#lib/server/env.server.ts";

export interface StoredObject {
  body: ReadableStream;
  contentType: string;
  cacheControl?: string | undefined;
  size?: number | undefined;
  etag?: string | undefined;
}

export interface PutOptions {
  contentType?: string | undefined;
  cacheControl?: string | undefined;
  metadata?: Record<string, string> | undefined;
}

export interface PutResult {
  key: string;
  url: string;
  size: number;
  contentType: string;
}

export interface ListObjectSummary {
  key: string;
  size: number;
  contentType?: string | undefined;
  lastModified?: string | undefined;
}

export interface ListResult {
  items: ListObjectSummary[];
  nextCursor?: string | undefined;
  truncated: boolean;
}

export type Seconds = number;

export interface StorageClient {
  put(key: string, body: ReadableStream | Uint8Array | Blob, opts?: PutOptions): Promise<PutResult>;
  read(key: string): Promise<StoredObject | null>;
  remove(key: string): Promise<void>;
  list(prefix?: string, cursor?: string, limit?: number): Promise<ListResult>;
  getPresignedUrl(key: string, expiresIn: Seconds): Promise<string>;
  putPresignedUrl(key: string, contentType: string, expiresIn: Seconds): Promise<string>;
}

export interface MailMessage {
  to: string;
  fromName?: string | undefined;
  locale: string;
  subject: string;
  text: string;
  html: string;
  unsubscribeUrl?: string | undefined;
  headers?: Record<string, string> | undefined;
}

export type EmailResult = { ok: true; delivered: string[]; queued?: string[] } | { ok: false; reason: string };

export interface EmailClient {
  send(message: MailMessage): Promise<EmailResult>;
}

export type RuntimeEnv = Env;

export interface AppServices {
  db: Db;
  storage: StorageClient;
  email: EmailClient;
  env: RuntimeEnv;
}
