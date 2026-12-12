CREATE TABLE `tickets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`guild_id` text NOT NULL,
	`channel_id` text,
	`owner_id` text NOT NULL,
	`category` text NOT NULL,
	`subject` text NOT NULL,
	`description` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`provisioning_status` text DEFAULT 'pending' NOT NULL,
	`claimed_by` text,
	`closed_by` text,
	`error_code` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`closed_at` integer,
	FOREIGN KEY (`guild_id`) REFERENCES `guild_configs`(`guild_id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tickets_channel_id_idx` ON `tickets` (`channel_id`);--> statement-breakpoint
CREATE INDEX `tickets_guild_status_idx` ON `tickets` (`guild_id`,`status`);--> statement-breakpoint
CREATE INDEX `tickets_guild_owner_idx` ON `tickets` (`guild_id`,`owner_id`,`status`);--> statement-breakpoint
CREATE INDEX `tickets_provisioning_status_idx` ON `tickets` (`guild_id`,`provisioning_status`);