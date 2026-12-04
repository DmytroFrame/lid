CREATE TABLE `push_log` (
	`id` text PRIMARY KEY NOT NULL,
	`ts` integer NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`audience` text NOT NULL,
	`queued` integer DEFAULT 0 NOT NULL,
	`sent` integer DEFAULT 0 NOT NULL,
	`failed` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `push_log_ts` ON `push_log` (`ts`);--> statement-breakpoint
CREATE TABLE `push_subs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`endpoint` text NOT NULL,
	`p256dh` text NOT NULL,
	`auth` text NOT NULL,
	`tz` text NOT NULL,
	`lang` text NOT NULL,
	`remind_at` integer,
	`streak_alerts` integer DEFAULT true NOT NULL,
	`live_alerts` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`sent_daily` text,
	`sent_streak1` text,
	`sent_streak2` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `push_subs_endpoint_unique` ON `push_subs` (`endpoint`);--> statement-breakpoint
CREATE INDEX `push_subs_user` ON `push_subs` (`user_id`);