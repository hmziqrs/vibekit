CREATE TABLE `checkout_session` (
	`owner_key` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
ALTER TABLE `api_key` ADD `previous_key_expires_at` integer;--> statement-breakpoint
ALTER TABLE `api_key` ADD `previous_key_hash` text;--> statement-breakpoint
CREATE INDEX `api_key_previous_hash_idx` ON `api_key` (`previous_key_hash`);