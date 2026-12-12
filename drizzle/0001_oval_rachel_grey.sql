CREATE TABLE `channel_automation_states` (
	`guild_id` text NOT NULL,
	`channel_id` text NOT NULL,
	`sticky_message_id` text,
	`sticky_message_count` integer DEFAULT 0 NOT NULL,
	`sticky_last_posted_at` integer,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`guild_id`, `channel_id`),
	FOREIGN KEY (`guild_id`) REFERENCES `guild_configs`(`guild_id`) ON UPDATE no action ON DELETE cascade
);
