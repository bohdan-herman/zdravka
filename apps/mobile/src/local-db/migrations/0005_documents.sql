CREATE TABLE `child_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`camp_id` text NOT NULL,
	`child_id` text NOT NULL,
	`kind` text NOT NULL,
	`status` text NOT NULL,
	`content_type` text NOT NULL,
	`byte_size` integer NOT NULL,
	`sha256` text NOT NULL,
	`from_parent` integer NOT NULL,
	`source_submission_id` text,
	`stored_at` text,
	`deleted_at` text,
	`created_at` text NOT NULL,
	`version` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `documents_child` ON `child_documents` (`camp_id`,`child_id`);--> statement-breakpoint
CREATE TABLE `document_blobs` (
	`id` text PRIMARY KEY NOT NULL,
	`camp_id` text NOT NULL,
	`bytes` blob NOT NULL,
	`byte_size` integer NOT NULL,
	`saved_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `blobs_camp` ON `document_blobs` (`camp_id`);