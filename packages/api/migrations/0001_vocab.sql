CREATE TABLE `vocab` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`word` text NOT NULL,
	`translation` text NOT NULL,
	`gender` text,
	`lang` text NOT NULL,
	`qid` text,
	`added_at` integer NOT NULL,
	`box` integer DEFAULT 0 NOT NULL,
	`due` integer DEFAULT 0 NOT NULL,
	`updated` integer NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	PRIMARY KEY(`user_id`, `id`)
);
