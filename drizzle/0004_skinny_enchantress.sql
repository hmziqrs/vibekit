DROP INDEX `account_issuer_accountId_unique_idx`;--> statement-breakpoint
CREATE UNIQUE INDEX `account_providerId_accountId_unique_idx` ON `account` (`provider_id`,`account_id`);--> statement-breakpoint
ALTER TABLE `account` DROP COLUMN `issuer`;