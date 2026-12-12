CREATE TABLE `moderation_cases` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`guild_id` text NOT NULL,
	`target_id` text NOT NULL,
	`moderator_id` text,
	`action` text NOT NULL,
	`source` text NOT NULL,
	`reason` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`duration_ms` integer,
	`expires_at` integer,
	`related_case_id` integer,
	`error_code` text,
	`completed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`guild_id`) REFERENCES `guild_configs`(`guild_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`related_case_id`) REFERENCES `moderation_cases`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `moderation_cases_guild_idx` ON `moderation_cases` (`guild_id`,`id`);--> statement-breakpoint
CREATE INDEX `moderation_cases_target_idx` ON `moderation_cases` (`guild_id`,`target_id`,`id`);--> statement-breakpoint
CREATE INDEX `moderation_cases_status_idx` ON `moderation_cases` (`guild_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `moderation_cases_moderator_idx` ON `moderation_cases` (`guild_id`,`moderator_id`);--> statement-breakpoint
CREATE INDEX `moderation_cases_related_idx` ON `moderation_cases` (`related_case_id`);