CREATE TABLE `speech_voices` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`model_id` text NOT NULL,
	`name` text NOT NULL,
	`voice_id` text NOT NULL,
	`preview_asset_id` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `speech_voices_provider_name_unique` ON `speech_voices` (`provider`,`name`);
--> statement-breakpoint
CREATE UNIQUE INDEX `speech_voices_voice_id_unique` ON `speech_voices` (`voice_id`);
