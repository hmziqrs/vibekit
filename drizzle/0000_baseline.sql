CREATE TABLE `ab_assignment` (
	`assigned_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`experiment_id` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text,
	`user_id` text,
	`variant_id` text NOT NULL,
	FOREIGN KEY (`experiment_id`) REFERENCES `ab_experiment`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`variant_id`) REFERENCES `ab_variant`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `ab_assignment_experiment_idx` ON `ab_assignment` (`experiment_id`);--> statement-breakpoint
CREATE INDEX `ab_assignment_user_idx` ON `ab_assignment` (`user_id`);--> statement-breakpoint
CREATE INDEX `ab_assignment_session_idx` ON `ab_assignment` (`session_id`);--> statement-breakpoint
CREATE TABLE `ab_event` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`event_name` text NOT NULL,
	`event_type` text NOT NULL,
	`event_value` integer,
	`experiment_id` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`metadata` text DEFAULT '{}',
	`session_id` text,
	`user_id` text,
	`variant_id` text NOT NULL,
	FOREIGN KEY (`experiment_id`) REFERENCES `ab_experiment`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`variant_id`) REFERENCES `ab_variant`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `ab_event_experiment_idx` ON `ab_event` (`experiment_id`);--> statement-breakpoint
CREATE INDEX `ab_event_type_idx` ON `ab_event` (`event_type`);--> statement-breakpoint
CREATE INDEX `ab_event_created_idx` ON `ab_event` (`created_at`);--> statement-breakpoint
CREATE TABLE `ab_experiment` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`description` text,
	`end_date` integer,
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`start_date` integer,
	`status` text DEFAULT 'draft' NOT NULL,
	`target_metric` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`winning_variant_id` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ab_experiment_key_unique` ON `ab_experiment` (`key`);--> statement-breakpoint
CREATE INDEX `ab_experiment_key_idx` ON `ab_experiment` (`key`);--> statement-breakpoint
CREATE INDEX `ab_experiment_status_idx` ON `ab_experiment` (`status`);--> statement-breakpoint
CREATE TABLE `ab_variant` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`description` text,
	`experiment_id` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`is_control` integer DEFAULT false NOT NULL,
	`name` text NOT NULL,
	`payload` text DEFAULT '{}',
	`traffic_percentage` integer DEFAULT 50 NOT NULL,
	FOREIGN KEY (`experiment_id`) REFERENCES `ab_experiment`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `ab_variant_experiment_idx` ON `ab_variant` (`experiment_id`);--> statement-breakpoint
CREATE TABLE `audit_log` (
	`action` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`entity_id` text NOT NULL,
	`entity_type` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`metadata` text,
	`user_id` text
);
--> statement-breakpoint
CREATE INDEX `audit_log_action_created_idx` ON `audit_log` (`action`,`created_at`);--> statement-breakpoint
CREATE TABLE `blog_post_view` (
	`country` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`is_completed` integer DEFAULT false NOT NULL,
	`post_id` text NOT NULL,
	`read_time` integer,
	`reading_progress` integer DEFAULT 0 NOT NULL,
	`referrer` text,
	`referrer_domain` text,
	`user_agent` text,
	`visitor_hash` text NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `blog_post`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `blog_post_view_post_created_idx` ON `blog_post_view` (`post_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `blog_post_view_post_visitor_idx` ON `blog_post_view` (`post_id`,`visitor_hash`);--> statement-breakpoint
CREATE TABLE `config_version` (
	`changed_by` text,
	`config_key` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`environment` text,
	`id` text PRIMARY KEY NOT NULL,
	`new_value` text,
	`old_value` text,
	FOREIGN KEY (`changed_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `config_version_key_idx` ON `config_version` (`config_key`);--> statement-breakpoint
CREATE INDEX `config_version_created_idx` ON `config_version` (`created_at`);--> statement-breakpoint
CREATE TABLE `feature_flag` (
	`cohort_rules` text DEFAULT '{}',
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`dependencies` text DEFAULT '[]',
	`description` text,
	`enabled` integer DEFAULT false NOT NULL,
	`environment` text,
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`kill_switch` integer DEFAULT false NOT NULL,
	`name` text NOT NULL,
	`rollout_percentage` integer DEFAULT 0 NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `feature_flag_key_unique` ON `feature_flag` (`key`);--> statement-breakpoint
CREATE INDEX `feature_flag_key_idx` ON `feature_flag` (`key`);--> statement-breakpoint
CREATE INDEX `feature_flag_enabled_idx` ON `feature_flag` (`enabled`);--> statement-breakpoint
CREATE TABLE `system_config` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`description` text,
	`environment` text,
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`type` text DEFAULT 'string' NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_by` text,
	`value` text NOT NULL,
	FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `system_config_key_unique` ON `system_config` (`key`);--> statement-breakpoint
CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`issuer` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `account_userId_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `account_issuer_accountId_unique_idx` ON `account` (`issuer`,`account_id`);--> statement-breakpoint
CREATE TABLE `passkey` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text,
	`public_key` text NOT NULL,
	`user_id` text NOT NULL,
	`credential_id` text NOT NULL,
	`counter` integer NOT NULL,
	`device_type` text NOT NULL,
	`backed_up` integer NOT NULL,
	`transports` text,
	`created_at` integer,
	`aaguid` text,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `passkey_userId_idx` ON `passkey` (`user_id`);--> statement-breakpoint
CREATE INDEX `passkey_credentialID_idx` ON `passkey` (`credential_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `passkey_credentialID_unique_idx` ON `passkey` (`credential_id`);--> statement-breakpoint
CREATE TABLE `rate_limit` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`count` integer NOT NULL,
	`last_request` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rate_limit_key_unique` ON `rate_limit` (`key`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_userId_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE TABLE `two_factor` (
	`id` text PRIMARY KEY NOT NULL,
	`secret` text NOT NULL,
	`backup_codes` text NOT NULL,
	`user_id` text NOT NULL,
	`verified` integer DEFAULT true,
	`failed_verification_count` integer DEFAULT 0,
	`locked_until` integer,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `twoFactor_secret_idx` ON `two_factor` (`secret`);--> statement-breakpoint
CREATE INDEX `twoFactor_userId_idx` ON `two_factor` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `twoFactor_userId_unique_idx` ON `two_factor` (`user_id`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`two_factor_enabled` integer DEFAULT false,
	`ban_expires_at` integer,
	`ban_reason` text,
	`bio` text,
	`deleted_at` integer,
	`display_name` text,
	`last_login_at` integer,
	`onboarding_completed` integer DEFAULT false NOT NULL,
	`onboarding_step` integer DEFAULT 0 NOT NULL,
	`profile_slug` text,
	`role` text DEFAULT 'user',
	`status` text DEFAULT 'active',
	`timezone` text,
	`terms_accepted_at` integer,
	`terms_accepted_version` text DEFAULT '1'
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `user_profile_slug_unique` ON `user` (`profile_slug`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);--> statement-breakpoint
CREATE TABLE `coupon` (
	`active` integer DEFAULT true NOT NULL,
	`code` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`currency` text(3) NOT NULL,
	`duration` text DEFAULT 'once' NOT NULL,
	`duration_in_months` integer,
	`id` text PRIMARY KEY NOT NULL,
	`max_redemptions` integer,
	`name` text NOT NULL,
	`percent_off` integer NOT NULL,
	`redeem_by` integer,
	`stripe_coupon_id` text,
	`times_redeemed` integer DEFAULT 0 NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`valid` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `coupon_code_unique` ON `coupon` (`code`);--> statement-breakpoint
CREATE TABLE `coupon_redemption` (
	`coupon_id` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text NOT NULL,
	PRIMARY KEY(`coupon_id`, `user_id`),
	FOREIGN KEY (`coupon_id`) REFERENCES `coupon`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `integration` (
	`access_token` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`external_account_id` text,
	`id` text PRIMARY KEY NOT NULL,
	`last_error` text,
	`last_synced_at` integer,
	`metadata` text,
	`organization_id` text,
	`provider` text NOT NULL,
	`refresh_token` text,
	`scopes` text DEFAULT '[]' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`token_expires_at` integer,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `integration_user_idx` ON `integration` (`user_id`);--> statement-breakpoint
CREATE INDEX `integration_org_idx` ON `integration` (`organization_id`);--> statement-breakpoint
CREATE INDEX `integration_provider_idx` ON `integration` (`provider`,`status`);--> statement-breakpoint
CREATE TABLE `invoice` (
	`amount_in_cents` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`currency` text(3) NOT NULL,
	`due_date` integer,
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text,
	`paid_at` integer,
	`pdf_url` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`stripe_invoice_id` text,
	`subscription_id` text,
	`tax_amount_in_cents` integer DEFAULT 0,
	`user_id` text,
	FOREIGN KEY (`subscription_id`) REFERENCES `subscription`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `invoice_paid_at_idx` ON `invoice` (`paid_at`);--> statement-breakpoint
CREATE INDEX `invoice_stripe_idx` ON `invoice` (`stripe_invoice_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `invoice_stripe_unique_idx` ON `invoice` (`stripe_invoice_id`);--> statement-breakpoint
CREATE INDEX `invoice_status_idx` ON `invoice` (`status`);--> statement-breakpoint
CREATE INDEX `invoice_user_idx` ON `invoice` (`user_id`);--> statement-breakpoint
CREATE INDEX `invoice_user_status_idx` ON `invoice` (`user_id`,`status`);--> statement-breakpoint
CREATE INDEX `invoice_org_idx` ON `invoice` (`organization_id`);--> statement-breakpoint
CREATE TABLE `payment_method` (
	`brand` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`expiry_month` integer,
	`expiry_year` integer,
	`id` text PRIMARY KEY NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`last4` text,
	`stripe_payment_method_id` text NOT NULL,
	`type` text NOT NULL,
	`user_id` text,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `payment_method_stripe_idx` ON `payment_method` (`stripe_payment_method_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `payment_method_stripe_unique_idx` ON `payment_method` (`stripe_payment_method_id`);--> statement-breakpoint
CREATE INDEX `payment_method_user_idx` ON `payment_method` (`user_id`);--> statement-breakpoint
CREATE TABLE `stripe_webhook_event` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`error_message` text,
	`event_id` text NOT NULL,
	`event_type` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`next_retry_at` integer,
	`processed_at` integer,
	`retry_count` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stripe_webhook_event_event_id_unique` ON `stripe_webhook_event` (`event_id`);--> statement-breakpoint
CREATE INDEX `stripe_webhook_status_next_retry_idx` ON `stripe_webhook_event` (`status`,`next_retry_at`);--> statement-breakpoint
CREATE TABLE `subscription` (
	`canceled_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`current_period_end` integer NOT NULL,
	`current_period_start` integer NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`metadata` text,
	`organization_id` text,
	`plan_id` text NOT NULL,
	`status` text DEFAULT 'incomplete' NOT NULL,
	`stripe_customer_id` text,
	`stripe_price_id` text,
	`stripe_subscription_id` text,
	`trial_end` integer,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`plan_id`) REFERENCES `subscription_plan`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `subscription_canceled_at_idx` ON `subscription` (`canceled_at`);--> statement-breakpoint
CREATE INDEX `subscription_org_idx` ON `subscription` (`organization_id`);--> statement-breakpoint
CREATE INDEX `subscription_status_idx` ON `subscription` (`status`);--> statement-breakpoint
CREATE INDEX `subscription_stripe_customer_idx` ON `subscription` (`stripe_customer_id`);--> statement-breakpoint
CREATE INDEX `subscription_stripe_sub_idx` ON `subscription` (`stripe_subscription_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `subscription_stripe_sub_unique_idx` ON `subscription` (`stripe_subscription_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `subscription_org_live_idx` ON `subscription` (`organization_id`) WHERE "subscription"."organization_id" is not null and "subscription"."status" <> 'canceled';--> statement-breakpoint
CREATE INDEX `subscription_user_idx` ON `subscription` (`user_id`);--> statement-breakpoint
CREATE INDEX `subscription_user_status_idx` ON `subscription` (`user_id`,`status`);--> statement-breakpoint
CREATE TABLE `subscription_event` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`from_plan_id` text,
	`id` text PRIMARY KEY NOT NULL,
	`metadata` text,
	`subscription_id` text NOT NULL,
	`to_plan_id` text,
	`type` text NOT NULL,
	FOREIGN KEY (`subscription_id`) REFERENCES `subscription`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `subscription_event_sub_idx` ON `subscription_event` (`subscription_id`);--> statement-breakpoint
CREATE TABLE `subscription_plan` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`currency` text(3) NOT NULL,
	`description` text,
	`features` text,
	`id` text PRIMARY KEY NOT NULL,
	`interval` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`name` text NOT NULL,
	`price_in_cents` integer NOT NULL,
	`slug` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`stripe_price_id` text,
	`tax_inclusive` integer DEFAULT false NOT NULL,
	`tax_rate` integer,
	`trial_days` integer DEFAULT 0 NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `subscription_plan_slug_unique` ON `subscription_plan` (`slug`);--> statement-breakpoint
CREATE INDEX `subscription_plan_active_idx` ON `subscription_plan` (`is_active`);--> statement-breakpoint
CREATE INDEX `subscription_plan_slug_idx` ON `subscription_plan` (`slug`);--> statement-breakpoint
CREATE TABLE `usage_record` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`metric_type` text NOT NULL,
	`period_end` integer NOT NULL,
	`period_start` integer NOT NULL,
	`quantity` integer DEFAULT 0 NOT NULL,
	`subscription_id` text NOT NULL,
	FOREIGN KEY (`subscription_id`) REFERENCES `subscription`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `usage_record_sub_period_idx` ON `usage_record` (`subscription_id`,`period_start`,`period_end`);--> statement-breakpoint
CREATE TABLE `webhook_delivery` (
	`attempt_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`endpoint_id` text NOT NULL,
	`event_type` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`next_retry_at` integer,
	`payload` text NOT NULL,
	`response_body` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`status_code` integer,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`endpoint_id`) REFERENCES `webhook_endpoint`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `webhook_delivery_endpoint_idx` ON `webhook_delivery` (`endpoint_id`);--> statement-breakpoint
CREATE INDEX `webhook_delivery_status_idx` ON `webhook_delivery` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `webhook_delivery_event_type_idx` ON `webhook_delivery` (`event_type`,`created_at`);--> statement-breakpoint
CREATE TABLE `webhook_endpoint` (
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`description` text,
	`events` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`secret` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`url` text NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `webhook_endpoint_user_idx` ON `webhook_endpoint` (`user_id`);--> statement-breakpoint
CREATE INDEX `webhook_endpoint_active_idx` ON `webhook_endpoint` (`active`);--> statement-breakpoint
CREATE TABLE `blog_post` (
	`author_id` text NOT NULL,
	`canonical_url` text,
	`content_body` text,
	`cover_image_url` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`deleted_at` integer,
	`excerpt` text,
	`id` text PRIMARY KEY NOT NULL,
	`og_image_url` text,
	`published_at` integer,
	`scheduled_at` integer,
	`section_id` text,
	`seo_description` text,
	`seo_title` text,
	`slug` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`title` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`view_count` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`author_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`section_id`) REFERENCES `blog_section`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `blog_post_slug_unique` ON `blog_post` (`slug`);--> statement-breakpoint
CREATE INDEX `blog_post_status_deleted_published_idx` ON `blog_post` (`status`,`deleted_at`,`published_at`);--> statement-breakpoint
CREATE INDEX `blog_post_deleted_idx` ON `blog_post` (`deleted_at`);--> statement-breakpoint
CREATE INDEX `blog_post_section_idx` ON `blog_post` (`section_id`);--> statement-breakpoint
CREATE TABLE `blog_post_revision` (
	`author_id` text NOT NULL,
	`change_description` text,
	`content_body` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`excerpt` text,
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL,
	`title` text NOT NULL,
	FOREIGN KEY (`author_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`post_id`) REFERENCES `blog_post`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `blog_revision_post_id_idx` ON `blog_post_revision` (`post_id`);--> statement-breakpoint
CREATE TABLE `blog_post_series` (
	`post_id` text NOT NULL,
	`series_id` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`post_id`, `series_id`),
	FOREIGN KEY (`post_id`) REFERENCES `blog_post`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`series_id`) REFERENCES `blog_series`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `blog_post_series_post_id_idx` ON `blog_post_series` (`post_id`);--> statement-breakpoint
CREATE INDEX `blog_post_series_series_id_idx` ON `blog_post_series` (`series_id`);--> statement-breakpoint
CREATE TABLE `blog_post_slug_history` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`old_slug` text NOT NULL,
	`post_id` text NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `blog_post`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `blog_slug_history_old_slug_idx` ON `blog_post_slug_history` (`old_slug`);--> statement-breakpoint
CREATE TABLE `blog_post_tag` (
	`post_id` text NOT NULL,
	`tag_id` text NOT NULL,
	PRIMARY KEY(`post_id`, `tag_id`),
	FOREIGN KEY (`post_id`) REFERENCES `blog_post`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `blog_tag`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `blog_post_tag_post_id_idx` ON `blog_post_tag` (`post_id`);--> statement-breakpoint
CREATE INDEX `blog_post_tag_tag_id_idx` ON `blog_post_tag` (`tag_id`);--> statement-breakpoint
CREATE TABLE `blog_section` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`description` text,
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `blog_section_slug_unique` ON `blog_section` (`slug`);--> statement-breakpoint
CREATE INDEX `blog_section_sort_idx` ON `blog_section` (`sort_order`);--> statement-breakpoint
CREATE TABLE `blog_series` (
	`cover_image_url` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`description` text,
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `blog_series_slug_unique` ON `blog_series` (`slug`);--> statement-breakpoint
CREATE TABLE `blog_tag` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `blog_tag_slug_unique` ON `blog_tag` (`slug`);--> statement-breakpoint
CREATE TABLE `rate_limit_log` (
	`count` integer DEFAULT 1 NOT NULL,
	`key` text PRIMARY KEY NOT NULL,
	`reset_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `api_key` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`expires_at` integer,
	`id` text PRIMARY KEY NOT NULL,
	`key_hash` text NOT NULL,
	`key_prefix` text NOT NULL,
	`last_used_at` integer,
	`name` text NOT NULL,
	`rate_limit` integer,
	`request_count` integer DEFAULT 0 NOT NULL,
	`revoked_at` integer,
	`scopes` text NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `api_key_key_hash_unique` ON `api_key` (`key_hash`);--> statement-breakpoint
CREATE INDEX `api_key_user_idx` ON `api_key` (`user_id`);--> statement-breakpoint
CREATE INDEX `api_key_hash_idx` ON `api_key` (`key_hash`);--> statement-breakpoint
CREATE TABLE `api_key_usage_log` (
	`api_key_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`endpoint` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`ip_address` text,
	`method` text NOT NULL,
	`status_code` integer NOT NULL,
	`user_agent` text,
	FOREIGN KEY (`api_key_id`) REFERENCES `api_key`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `api_key_usage_api_key_idx` ON `api_key_usage_log` (`api_key_id`);--> statement-breakpoint
CREATE INDEX `api_key_usage_created_idx` ON `api_key_usage_log` (`created_at`);--> statement-breakpoint
CREATE TABLE `impersonation_session` (
	`admin_user_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`ended_at` integer,
	`id` text PRIMARY KEY NOT NULL,
	`reason` text,
	`session_token` text NOT NULL,
	`target_user_id` text,
	FOREIGN KEY (`admin_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`target_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `impersonation_admin_idx` ON `impersonation_session` (`admin_user_id`);--> statement-breakpoint
CREATE INDEX `impersonation_session_token_idx` ON `impersonation_session` (`session_token`);--> statement-breakpoint
CREATE UNIQUE INDEX `impersonation_session_token_unique_idx` ON `impersonation_session` (`session_token`);--> statement-breakpoint
CREATE TABLE `login_attempt` (
	`attempt_count` integer DEFAULT 0 NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`last_attempt_at` integer NOT NULL,
	`locked_until` integer
);
--> statement-breakpoint
CREATE TABLE `oauth_state` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`data` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE INDEX `oauth_state_created_idx` ON `oauth_state` (`created_at`);--> statement-breakpoint
CREATE TABLE `security_event` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`event_type` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`ip_address` text,
	`metadata` text,
	`user_agent` text,
	`user_id` text,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `security_event_type_created_idx` ON `security_event` (`event_type`,`created_at`);--> statement-breakpoint
CREATE INDEX `security_event_user_id_idx` ON `security_event` (`user_id`);--> statement-breakpoint
CREATE TABLE `trusted_device` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`expires_at` integer NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`ip_address` text,
	`token_hash` text NOT NULL,
	`user_agent` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `trusted_device_user_idx` ON `trusted_device` (`user_id`);--> statement-breakpoint
CREATE INDEX `trusted_device_expires_idx` ON `trusted_device` (`expires_at`);--> statement-breakpoint
CREATE TABLE `job` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`payload` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`run_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`max_attempts` integer DEFAULT 5 NOT NULL,
	`fence` integer DEFAULT 0 NOT NULL,
	`lease_owner` text,
	`lease_until` integer,
	`dedupe_key` text,
	`last_error` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT "job_status_check" CHECK("job"."status" in ('queued', 'leased', 'done', 'dead'))
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `job_dedupe_key_unique` ON `job` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `job_status_run_at_idx` ON `job` (`status`,`run_at`);--> statement-breakpoint
CREATE TABLE `schedule` (
	`name` text NOT NULL,
	`tick` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`name`, `tick`)
) STRICT;
--> statement-breakpoint
CREATE TABLE `announcement` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`created_by` text,
	`ends_at` integer,
	`id` text PRIMARY KEY NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`message` text NOT NULL,
	`starts_at` integer,
	`type` text DEFAULT 'info' NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `announcement_active_idx` ON `announcement` (`is_active`);--> statement-breakpoint
CREATE TABLE `contact_submission` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`email` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`message` text NOT NULL,
	`name` text NOT NULL,
	`subject` text NOT NULL,
	`type` text DEFAULT 'general'
);
--> statement-breakpoint
CREATE INDEX `contact_submission_created_idx` ON `contact_submission` (`created_at`);--> statement-breakpoint
CREATE TABLE `newsletter_subscriber` (
	`confirmation_token` text NOT NULL,
	`confirmed_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`email` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`ip_address` text,
	`name` text,
	`source` text DEFAULT 'blog',
	`status` text DEFAULT 'pending' NOT NULL,
	`unsubscribe_token` text NOT NULL,
	`unsubscribed_at` integer,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `newsletter_subscriber_confirmation_token_unique` ON `newsletter_subscriber` (`confirmation_token`);--> statement-breakpoint
CREATE UNIQUE INDEX `newsletter_subscriber_email_unique` ON `newsletter_subscriber` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `newsletter_subscriber_unsubscribe_token_unique` ON `newsletter_subscriber` (`unsubscribe_token`);--> statement-breakpoint
CREATE INDEX `newsletter_subscriber_status_idx` ON `newsletter_subscriber` (`status`);--> statement-breakpoint
CREATE INDEX `newsletter_subscriber_email_idx` ON `newsletter_subscriber` (`email`);--> statement-breakpoint
CREATE INDEX `newsletter_subscriber_token_idx` ON `newsletter_subscriber` (`confirmation_token`);--> statement-breakpoint
CREATE TABLE `notification` (
	`archived_at` integer,
	`body` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`entity_id` text,
	`entity_type` text,
	`id` text PRIMARY KEY NOT NULL,
	`link` text,
	`metadata` text,
	`read_at` integer,
	`title` text NOT NULL,
	`type` text DEFAULT 'info' NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `notification_user_read_idx` ON `notification` (`user_id`,`read_at`);--> statement-breakpoint
CREATE INDEX `notification_user_archived_idx` ON `notification` (`user_id`,`archived_at`);--> statement-breakpoint
CREATE TABLE `notification_preference` (
	`channel` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `notification_pref_user_type_idx` ON `notification_preference` (`user_id`,`type`,`channel`);--> statement-breakpoint
CREATE TABLE `push_subscription` (
	`auth` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`endpoint` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`p256dh` text NOT NULL,
	`user_agent` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `push_sub_user_idx` ON `push_subscription` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `push_sub_endpoint_idx` ON `push_subscription` (`endpoint`);--> statement-breakpoint
CREATE TABLE `waitlist_entry` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`email` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`ip_address` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `waitlist_entry_email_unique` ON `waitlist_entry` (`email`);--> statement-breakpoint
CREATE INDEX `waitlist_entry_created_idx` ON `waitlist_entry` (`created_at`);--> statement-breakpoint
CREATE TABLE `comment` (
	`author_id` text NOT NULL,
	`content` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`edited_at` integer,
	`html_content` text,
	`id` text PRIMARY KEY NOT NULL,
	`ip_address` text,
	`moderated_at` integer,
	`moderated_by` text,
	`parent_id` text,
	`post_id` text NOT NULL,
	`spam_reason` text,
	`spam_score` integer DEFAULT 0,
	`status` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_agent` text,
	FOREIGN KEY (`author_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`moderated_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`parent_id`) REFERENCES `comment`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`post_id`) REFERENCES `blog_post`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `comment_post_status_idx` ON `comment` (`post_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `comment_parent_idx` ON `comment` (`parent_id`);--> statement-breakpoint
CREATE INDEX `comment_author_idx` ON `comment` (`author_id`);--> statement-breakpoint
CREATE INDEX `comment_status_created_idx` ON `comment` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `content_report` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`description` text,
	`entity_id` text NOT NULL,
	`entity_type` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`reason` text NOT NULL,
	`reporter_id` text,
	`resolution_note` text,
	`resolved_at` integer,
	`resolved_by` text,
	`status` text DEFAULT 'pending' NOT NULL,
	FOREIGN KEY (`reporter_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`resolved_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `content_report_entity_idx` ON `content_report` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `content_report_status_created_idx` ON `content_report` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `upload_session` (
	`chunk_size` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`expires_at` integer NOT NULL,
	`file_name` text NOT NULL,
	`file_size` integer NOT NULL,
	`file_type` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`received_chunks` text DEFAULT '[]',
	`status` text DEFAULT 'pending' NOT NULL,
	`storage_key` text,
	`total_chunks` integer NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `upload_session_user_idx` ON `upload_session` (`user_id`);--> statement-breakpoint
CREATE INDEX `upload_session_status_idx` ON `upload_session` (`status`);--> statement-breakpoint
CREATE INDEX `upload_session_expires_idx` ON `upload_session` (`expires_at`);--> statement-breakpoint
CREATE TABLE `item` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`deleted_at` integer,
	`description` text,
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `item_user_deleted_idx` ON `item` (`user_id`,`deleted_at`);--> statement-breakpoint
CREATE TABLE `organization` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`deleted_at` integer,
	`description` text,
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`owner_id` text NOT NULL,
	`slug` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `organization_owner_id_idx` ON `organization` (`owner_id`);--> statement-breakpoint
CREATE INDEX `organization_slug_deleted_idx` ON `organization` (`slug`,`deleted_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `organization_slug_active_idx` ON `organization` (`slug`) WHERE "organization"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `organization_invitation` (
	`accepted_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`email` text NOT NULL,
	`expires_at` integer NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`invited_by` text NOT NULL,
	`organization_id` text NOT NULL,
	`role` text DEFAULT 'member' NOT NULL,
	`token` text NOT NULL,
	FOREIGN KEY (`invited_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `organization_invitation_token_unique` ON `organization_invitation` (`token`);--> statement-breakpoint
CREATE INDEX `org_invitation_email_idx` ON `organization_invitation` (`email`);--> statement-breakpoint
CREATE INDEX `org_invitation_org_id_idx` ON `organization_invitation` (`organization_id`);--> statement-breakpoint
CREATE INDEX `org_invitation_token_idx` ON `organization_invitation` (`token`);--> statement-breakpoint
CREATE UNIQUE INDEX `org_invitation_pending_idx` ON `organization_invitation` (`organization_id`,`email`) WHERE "organization_invitation"."accepted_at" is null;--> statement-breakpoint
CREATE TABLE `organization_member` (
	`id` text PRIMARY KEY NOT NULL,
	`joined_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`organization_id` text NOT NULL,
	`role` text DEFAULT 'member' NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `org_member_org_id_idx` ON `organization_member` (`organization_id`);--> statement-breakpoint
CREATE INDEX `org_member_user_id_idx` ON `organization_member` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `org_member_user_org_idx` ON `organization_member` (`user_id`,`organization_id`);--> statement-breakpoint
CREATE TABLE `team` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`deleted_at` integer,
	`description` text,
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`organization_id` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `team_organization_id_idx` ON `team` (`organization_id`);--> statement-breakpoint
CREATE TABLE `team_activity` (
	`action` text NOT NULL,
	`actor_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`entity_id` text,
	`entity_type` text,
	`id` text PRIMARY KEY NOT NULL,
	`metadata` text,
	`team_id` text NOT NULL,
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`team_id`) REFERENCES `team`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `team_activity_team_created_idx` ON `team_activity` (`team_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `team_member` (
	`id` text PRIMARY KEY NOT NULL,
	`joined_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`role` text DEFAULT 'member' NOT NULL,
	`team_id` text NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`team_id`) REFERENCES `team`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `team_member_team_id_idx` ON `team_member` (`team_id`);--> statement-breakpoint
CREATE INDEX `team_member_user_id_idx` ON `team_member` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `team_member_user_team_idx` ON `team_member` (`user_id`,`team_id`);--> statement-breakpoint
CREATE TABLE `search_content` (
	`id` integer PRIMARY KEY NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`title` text NOT NULL,
	`content` text NOT NULL,
	`metadata` text DEFAULT '{}',
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `search_content_entity_idx` ON `search_content` (`entity_type`,`entity_id`);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `audit_log_no_update` BEFORE UPDATE ON `audit_log`
BEGIN
  SELECT RAISE(ABORT, 'Audit log entries cannot be modified');
END;
--> statement-breakpoint

CREATE TRIGGER IF NOT EXISTS `audit_log_no_delete` BEFORE DELETE ON `audit_log`
BEGIN
  SELECT RAISE(ABORT, 'Audit log entries cannot be deleted');
END;
