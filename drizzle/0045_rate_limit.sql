-- Better Auth 1.7: database-backed rate limiting (`rateLimit.storage: 'database'`)
CREATE TABLE IF NOT EXISTS `rate_limit` (
  `id` text PRIMARY KEY NOT NULL,
  `key` text NOT NULL UNIQUE,
  `count` integer NOT NULL,
  `last_request` integer NOT NULL
);
