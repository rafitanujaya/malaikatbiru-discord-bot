CREATE TABLE `voice_channel_states` (
	`channel_id` text PRIMARY KEY NOT NULL,
	`guild_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`locked` integer DEFAULT false NOT NULL,
	`empty_since` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`guild_id`) REFERENCES `guild_configs`(`guild_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `voice_channel_states_guild_idx` ON `voice_channel_states` (`guild_id`);--> statement-breakpoint
CREATE INDEX `voice_channel_states_owner_idx` ON `voice_channel_states` (`guild_id`,`owner_id`);