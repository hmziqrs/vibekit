-- Sections (news/magazine categories) + author profile slugs
CREATE TABLE IF NOT EXISTS `blog_section` (
  `id` text PRIMARY KEY NOT NULL,
  `name` text NOT NULL,
  `slug` text NOT NULL UNIQUE,
  `description` text,
  `sort_order` integer DEFAULT 0 NOT NULL,
  `created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
  `updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
CREATE INDEX IF NOT EXISTS `blog_section_sort_idx` ON `blog_section` (`sort_order`);
-- SQLite allows ADD COLUMN with a REFERENCES clause when the default is NULL;
-- the FK applies to rows inserted after this migration.
ALTER TABLE `blog_post` ADD COLUMN `section_id` text REFERENCES `blog_section`(`id`) ON DELETE set null;
CREATE INDEX IF NOT EXISTS `blog_post_section_idx` ON `blog_post` (`section_id`);
ALTER TABLE `user` ADD COLUMN `profile_slug` text;
CREATE UNIQUE INDEX IF NOT EXISTS `user_profile_slug_unique` ON `user` (`profile_slug`);
