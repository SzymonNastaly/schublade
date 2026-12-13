CREATE TABLE `application_authorization_codes` (
	`id` text PRIMARY KEY NOT NULL,
	`consent_sha256` text NOT NULL,
	`code_sha256` text NOT NULL,
	`code_challenge` text NOT NULL,
	`archive_origin` text NOT NULL,
	`client_id` text NOT NULL,
	`description` text NOT NULL,
	`level` text NOT NULL,
	`token_lifetime_days` integer,
	`member_email` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`expires_at` integer NOT NULL,
	`redeemed_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `application_authorization_codes_consent_sha256_index` ON `application_authorization_codes` (`consent_sha256`);--> statement-breakpoint
CREATE UNIQUE INDEX `application_authorization_codes_code_sha256_index` ON `application_authorization_codes` (`code_sha256`);