CREATE TABLE `payroll_plans` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`name` text NOT NULL,
	`net_pay_sen` integer DEFAULT 0 NOT NULL,
	`leftover_account_id` integer,
	`goal_account_id` integer,
	`goal_sen` integer,
	`is_active` integer DEFAULT false NOT NULL,
	`last_run_at` integer,
	`last_net_pay_sen` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`leftover_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`goal_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `payroll_plans_user_id_idx` ON `payroll_plans` (`user_id`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_payroll_allocations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`plan_id` integer NOT NULL,
	`account_id` integer NOT NULL,
	`kind` text DEFAULT 'fixed' NOT NULL,
	`amount_sen` integer DEFAULT 0 NOT NULL,
	`percent_bp` integer,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`plan_id`) REFERENCES `payroll_plans`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `payroll_plans`("user_id", "name", "net_pay_sen", "is_active", "created_at", "updated_at") SELECT "user_id", 'Previous split', SUM("amount_sen"), 0, MIN("created_at"), MAX("updated_at") FROM `payroll_allocations` GROUP BY "user_id";--> statement-breakpoint
INSERT INTO `__new_payroll_allocations`("id", "user_id", "plan_id", "account_id", "kind", "amount_sen", "percent_bp", "position", "created_at", "updated_at") SELECT a."id", a."user_id", p."id", a."account_id", 'fixed', a."amount_sen", NULL, a."id", a."created_at", a."updated_at" FROM `payroll_allocations` a JOIN `payroll_plans` p ON p."user_id" = a."user_id" AND p."name" = 'Previous split';--> statement-breakpoint
DROP TABLE `payroll_allocations`;--> statement-breakpoint
ALTER TABLE `__new_payroll_allocations` RENAME TO `payroll_allocations`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `payroll_allocations_user_id_idx` ON `payroll_allocations` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `payroll_allocations_plan_account_unique` ON `payroll_allocations` (`plan_id`,`account_id`);