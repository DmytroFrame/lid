CREATE TABLE `ai_cache` (
	`key` text PRIMARY KEY NOT NULL,
	`result` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `ai_usage` (
	`day` text PRIMARY KEY NOT NULL,
	`n` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `answers` (
	`id` text NOT NULL,
	`user_id` text NOT NULL,
	`qid` text NOT NULL,
	`correct` integer NOT NULL,
	`day` text NOT NULL,
	`ts` integer NOT NULL,
	`counted` integer DEFAULT true NOT NULL,
	PRIMARY KEY(`user_id`, `id`)
);
--> statement-breakpoint
CREATE INDEX `answers_user_day_qid` ON `answers` (`user_id`,`day`,`qid`);--> statement-breakpoint
CREATE INDEX `answers_user_qid_ts` ON `answers` (`user_id`,`qid`,`ts`);--> statement-breakpoint
CREATE TABLE `cards` (
	`user_id` text NOT NULL,
	`qid` text NOT NULL,
	`box` integer NOT NULL,
	`due` integer NOT NULL,
	`updated` integer NOT NULL,
	PRIMARY KEY(`user_id`, `qid`)
);
--> statement-breakpoint
CREATE TABLE `exams` (
	`id` text NOT NULL,
	`user_id` text NOT NULL,
	`ts` integer NOT NULL,
	`score` integer NOT NULL,
	`total` integer NOT NULL,
	`duration_s` integer NOT NULL,
	`wrong` text NOT NULL,
	PRIMARY KEY(`user_id`, `id`)
);
--> statement-breakpoint
CREATE INDEX `exams_user_ts` ON `exams` (`user_id`,`ts`);--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`n` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`name` text NOT NULL,
	`emoji` text NOT NULL,
	`color` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`wrong` integer DEFAULT 0 NOT NULL,
	`streak` integer DEFAULT 0 NOT NULL,
	`best_streak` integer DEFAULT 0 NOT NULL,
	`streak_day` text,
	`today` text,
	`today_count` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `users_rate` ON `users` (`total`,`wrong`);--> statement-breakpoint
CREATE TABLE `weekly` (
	`user_id` text NOT NULL,
	`week` text NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`wrong` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`user_id`, `week`)
);
--> statement-breakpoint
CREATE INDEX `weekly_week` ON `weekly` (`week`,`total`);