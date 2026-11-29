CREATE TABLE `hold_blocks` (
	`id` text PRIMARY KEY NOT NULL,
	`hold_id` text NOT NULL,
	`position` integer NOT NULL,
	`name` text NOT NULL,
	`figure` text NOT NULL,
	`operation` text NOT NULL,
	`locked` integer DEFAULT false NOT NULL,
	`geometry` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `hold_blocks_hold_id_idx` ON `hold_blocks` (`hold_id`);--> statement-breakpoint
CREATE TABLE `hold_dimensions` (
	`id` text PRIMARY KEY NOT NULL,
	`hold_id` text NOT NULL,
	`a` text NOT NULL,
	`b` text NOT NULL,
	`axis` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `hold_dimensions_hold_id_idx` ON `hold_dimensions` (`hold_id`);--> statement-breakpoint
CREATE TABLE `holds` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`dirty` integer DEFAULT true NOT NULL,
	`server_version` integer,
	`vessel_id` text NOT NULL,
	`name` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`volume_m3` real DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `holds_vessel_id_idx` ON `holds` (`vessel_id`);--> statement-breakpoint
CREATE TABLE `vessels` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`dirty` integer DEFAULT true NOT NULL,
	`server_version` integer,
	`name` text NOT NULL,
	`capture_factor` real NOT NULL
);
