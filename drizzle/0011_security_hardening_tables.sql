CREATE TABLE `audit_events` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_kind` text NOT NULL,
	`actor_identifier` text,
	`action` text NOT NULL,
	`target_identifier` text,
	`detail` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `audit_events_created_at_index` ON `audit_events` (`created_at`);--> statement-breakpoint
CREATE TABLE `client_registration_window` (
	`single_row` integer PRIMARY KEY NOT NULL,
	`open_until` integer,
	CONSTRAINT "client_registration_window_single_row_check" CHECK("client_registration_window"."single_row" = 1)
);
--> statement-breakpoint
CREATE TABLE `pending_search_deletions` (
	`document_id` text PRIMARY KEY NOT NULL,
	`item_id` text,
	`deleted_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
ALTER TABLE `api_tokens` ADD `expires_at` integer;--> statement-breakpoint
ALTER TABLE `documents` ADD `search_index_item_id` text;--> statement-breakpoint
ALTER TABLE `documents` ADD `deleted_at` integer;--> statement-breakpoint
CREATE INDEX `documents_deleted_at_index` ON `documents` (`deleted_at`);