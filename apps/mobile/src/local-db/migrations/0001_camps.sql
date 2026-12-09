CREATE TABLE `camps` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`starts_on` text NOT NULL,
	`ends_on` text NOT NULL,
	`timezone` text NOT NULL,
	`is_demo` integer NOT NULL,
	`demo_expires_at` text,
	`closed_at` text,
	`reports_published_at` text,
	`version` integer NOT NULL,
	`role` text NOT NULL,
	`cursor` integer DEFAULT 0 NOT NULL
);
