CREATE TABLE `live_rounds` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`teacher_id` text NOT NULL,
	`qid` text NOT NULL,
	`started_at` integer NOT NULL,
	`closed_at` integer NOT NULL,
	`votes` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `live_rounds_session` ON `live_rounds` (`session_id`);--> statement-breakpoint
CREATE INDEX `live_rounds_started` ON `live_rounds` (`started_at`);--> statement-breakpoint
ALTER TABLE `answers` ADD `translated` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `role` text DEFAULT 'student' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `banned` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `last_active` integer;