CREATE TABLE `children` (
	`id` text PRIMARY KEY NOT NULL,
	`camp_id` text NOT NULL,
	`first_name` text NOT NULL,
	`last_name` text NOT NULL,
	`birth_date` text NOT NULL,
	`group_name` text,
	`guardian_name` text,
	`guardian_phone` text,
	`insurer_code` text,
	`allergies` text NOT NULL,
	`chronic_conditions` text NOT NULL,
	`notes` text NOT NULL,
	`departed_at` text,
	`version` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `children_camp` ON `children` (`camp_id`,`last_name`,`first_name`);--> statement-breakpoint
CREATE TABLE `diary_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`camp_id` text NOT NULL,
	`child_id` text NOT NULL,
	`kind` text NOT NULL,
	`occurred_at` text NOT NULL,
	`summary` text NOT NULL,
	`details` text,
	`body_view` text,
	`body_x` real,
	`body_y` real,
	`body_region` text,
	`data` text NOT NULL,
	`supersedes_id` text,
	`follow_up_of_id` text,
	`resolves_dose_event_id` text,
	`parent_visible` integer NOT NULL,
	`recorded_at` text NOT NULL,
	`recorded_by_id` text,
	`recorded_by_name` text NOT NULL,
	`device_id` text NOT NULL,
	`received_at` text
);
--> statement-breakpoint
CREATE INDEX `diary_child` ON `diary_entries` (`camp_id`,`child_id`,`occurred_at`);--> statement-breakpoint
CREATE INDEX `diary_kind` ON `diary_entries` (`camp_id`,`kind`);--> statement-breakpoint
CREATE TABLE `dose_events` (
	`id` text PRIMARY KEY NOT NULL,
	`camp_id` text NOT NULL,
	`child_id` text NOT NULL,
	`plan_id` text NOT NULL,
	`slot_at` text,
	`status` text NOT NULL,
	`note` text,
	`recorded_at` text NOT NULL,
	`recorded_by_id` text,
	`recorded_by_name` text NOT NULL,
	`device_id` text NOT NULL,
	`received_at` text
);
--> statement-breakpoint
CREATE INDEX `doses_plan_slot` ON `dose_events` (`plan_id`,`slot_at`);--> statement-breakpoint
CREATE INDEX `doses_child` ON `dose_events` (`camp_id`,`child_id`);--> statement-breakpoint
CREATE TABLE `medication_plans` (
	`id` text PRIMARY KEY NOT NULL,
	`camp_id` text NOT NULL,
	`child_id` text NOT NULL,
	`drug_name` text NOT NULL,
	`dose_text` text NOT NULL,
	`route` text NOT NULL,
	`schedule_times` text NOT NULL,
	`as_needed` integer NOT NULL,
	`starts_on` text NOT NULL,
	`ends_on` text,
	`instructions` text,
	`discontinued_at` text,
	`version` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `plans_child` ON `medication_plans` (`camp_id`,`child_id`);--> statement-breakpoint
CREATE TABLE `members` (
	`id` text PRIMARY KEY NOT NULL,
	`camp_id` text NOT NULL,
	`user_id` text NOT NULL,
	`display_name` text NOT NULL,
	`role` text NOT NULL,
	`joined_at` text NOT NULL,
	`revoked_at` text
);
--> statement-breakpoint
CREATE INDEX `members_camp` ON `members` (`camp_id`);--> statement-breakpoint
CREATE TABLE `outbox` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`mutation_id` text NOT NULL,
	`camp_id` text NOT NULL,
	`row_entity` text NOT NULL,
	`row_id` text NOT NULL,
	`payload` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `outbox_mutation_id_unique` ON `outbox` (`mutation_id`);--> statement-breakpoint
CREATE INDEX `outbox_camp` ON `outbox` (`camp_id`,`seq`);--> statement-breakpoint
CREATE INDEX `outbox_row` ON `outbox` (`row_entity`,`row_id`);--> statement-breakpoint
CREATE TABLE `sync_problems` (
	`mutation_id` text PRIMARY KEY NOT NULL,
	`camp_id` text NOT NULL,
	`status` text NOT NULL,
	`code` text,
	`payload` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `problems_camp` ON `sync_problems` (`camp_id`);--> statement-breakpoint
ALTER TABLE `camps` ADD `epoch` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `camps` ADD `last_sync_at` text;