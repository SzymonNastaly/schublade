CREATE TABLE `release_monitoring` (
	`single_row` integer PRIMARY KEY NOT NULL,
	`monitoring_enabled` integer NOT NULL,
	`newest_release_number` integer,
	`newest_release_published_at` integer,
	`newest_release_changes_url` text,
	`checked_at` integer,
	CONSTRAINT "release_monitoring_single_row_check" CHECK("release_monitoring"."single_row" = 1)
);
