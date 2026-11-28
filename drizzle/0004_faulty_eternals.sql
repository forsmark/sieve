CREATE TABLE `auto_analysis_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`posting_id` text NOT NULL,
	`queued_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `auto_analysis_log_queued` ON `auto_analysis_log` (`queued_at`);