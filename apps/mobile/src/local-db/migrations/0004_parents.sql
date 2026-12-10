CREATE TABLE `parent_links` (
	`id` text PRIMARY KEY NOT NULL,
	`camp_id` text NOT NULL,
	`child_id` text NOT NULL,
	`expires_at` text NOT NULL,
	`last_used_at` text,
	`revoked_at` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `parent_links_child` ON `parent_links` (`camp_id`,`child_id`);--> statement-breakpoint
CREATE TABLE `parent_submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`camp_id` text NOT NULL,
	`child_id` text NOT NULL,
	`parent_link_id` text NOT NULL,
	`kind` text NOT NULL,
	`schema_version` integer NOT NULL,
	`payload` text NOT NULL,
	`declaration_date` text,
	`submitted_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `submissions_camp` ON `parent_submissions` (`camp_id`,`submitted_at`);--> statement-breakpoint
CREATE INDEX `submissions_child` ON `parent_submissions` (`camp_id`,`child_id`,`kind`);--> statement-breakpoint
CREATE TABLE `submission_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`camp_id` text NOT NULL,
	`submission_id` text NOT NULL,
	`outcome` text NOT NULL,
	`note` text,
	`reviewed_by_id` text,
	`reviewed_by_name` text NOT NULL,
	`device_id` text NOT NULL,
	`recorded_at` text NOT NULL,
	`received_at` text
);
--> statement-breakpoint
CREATE INDEX `reviews_submission` ON `submission_reviews` (`submission_id`,`recorded_at`);