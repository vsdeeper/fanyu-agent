CREATE TABLE `ai_studios` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`workflow_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`workflow_id`) REFERENCES `workflows`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `ai_studios_workflow_id_idx` ON `ai_studios` (`workflow_id`);
--> statement-breakpoint
CREATE TABLE `ai_studio_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`studio_id` text NOT NULL,
	`name` text NOT NULL,
	`inputs` text NOT NULL,
	`status` text NOT NULL,
	`node_outputs` text NOT NULL,
	`paused_node_id` text,
	`active_node_id` text,
	`error` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`studio_id`) REFERENCES `ai_studios`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `ai_studio_tasks_studio_id_idx` ON `ai_studio_tasks` (`studio_id`);
