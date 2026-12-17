CREATE TABLE `body_measurements` (
	`id` text PRIMARY KEY NOT NULL,
	`day` text NOT NULL,
	`waist_cm` real,
	`chest_cm` real,
	`arm_cm` real,
	`thigh_cm` real,
	`hip_cm` real,
	`neck_cm` real,
	`note` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE INDEX `body_measurements_day_idx` ON `body_measurements` (`day`);--> statement-breakpoint
CREATE TABLE `body_weight_log` (
	`id` text PRIMARY KEY NOT NULL,
	`day` text NOT NULL,
	`weight_kg` real NOT NULL,
	`note` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE INDEX `body_weight_log_day_idx` ON `body_weight_log` (`day`);--> statement-breakpoint
CREATE TABLE `daily_targets` (
	`day` text PRIMARY KEY NOT NULL,
	`protein_goal_g` integer NOT NULL,
	`water_goal_ml` integer NOT NULL,
	`dsa_target` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `profile` (
	`id` integer PRIMARY KEY DEFAULT 1 NOT NULL,
	`name` text,
	`body_weight_kg` real,
	`protein_goal_g` integer,
	`water_goal_ml` integer,
	`dsa_target` integer,
	`dsa_target_date` text,
	`dsa_language` text,
	`training_days_per_week` integer,
	`split` text,
	`week_start` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "profile_single_row" CHECK("profile"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `seed_meta` (
	`id` integer PRIMARY KEY DEFAULT 1 NOT NULL,
	`version` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "seed_meta_single_row" CHECK("seed_meta"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cardio_log` (
	`id` text PRIMARY KEY NOT NULL,
	`day` text NOT NULL,
	`type` text NOT NULL,
	`minutes` real NOT NULL,
	`distance_km` real,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE INDEX `cardio_log_day_idx` ON `cardio_log` (`day`);--> statement-breakpoint
CREATE TABLE `exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`primary_muscle` text NOT NULL,
	`secondary_muscles` text DEFAULT '[]' NOT NULL,
	`equipment` text,
	`type` text NOT NULL,
	`notes` text,
	`is_custom` integer DEFAULT false NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `gym_plates` (
	`kg` real PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `program_days` (
	`id` text PRIMARY KEY NOT NULL,
	`program_id` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`weekday` integer,
	`name` text NOT NULL,
	`kind` text DEFAULT 'workout' NOT NULL,
	`template_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`program_id`) REFERENCES `programs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`template_id`) REFERENCES `templates`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `program_days_program_idx` ON `program_days` (`program_id`);--> statement-breakpoint
CREATE INDEX `program_days_template_idx` ON `program_days` (`template_id`);--> statement-breakpoint
CREATE TABLE `programs` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`mode` text NOT NULL,
	`is_active` integer DEFAULT false NOT NULL,
	`deload_every_weeks` integer,
	`started_day` text,
	`archived` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `rotation_state` (
	`program_id` text PRIMARY KEY NOT NULL,
	`current_day_order` integer DEFAULT 0 NOT NULL,
	`updated_day` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`program_id`) REFERENCES `programs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `sets` (
	`id` text PRIMARY KEY NOT NULL,
	`workout_exercise_id` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`set_type` text DEFAULT 'normal' NOT NULL,
	`weight_kg` real,
	`per_side` integer DEFAULT false NOT NULL,
	`added_or_assist_kg` real,
	`reps` integer,
	`duration_sec` integer,
	`distance_m` real,
	`rpe` real,
	`completed` integer DEFAULT false NOT NULL,
	`is_pr_weight` integer DEFAULT false NOT NULL,
	`is_pr_e1rm` integer DEFAULT false NOT NULL,
	`is_pr_reps` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`workout_exercise_id`) REFERENCES `workout_exercises`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sets_workout_exercise_idx` ON `sets` (`workout_exercise_id`);--> statement-breakpoint
CREATE TABLE `template_exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`template_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`target_sets` integer DEFAULT 3 NOT NULL,
	`rep_min` integer,
	`rep_max` integer,
	`rest_sec` integer,
	`superset_group` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`template_id`) REFERENCES `templates`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `template_exercises_template_idx` ON `template_exercises` (`template_id`);--> statement-breakpoint
CREATE INDEX `template_exercises_exercise_idx` ON `template_exercises` (`exercise_id`);--> statement-breakpoint
CREATE TABLE `templates` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workout_exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`workout_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`note` text,
	`superset_group` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`workout_id`) REFERENCES `workouts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `workout_exercises_workout_idx` ON `workout_exercises` (`workout_id`);--> statement-breakpoint
CREATE INDEX `workout_exercises_exercise_idx` ON `workout_exercises` (`exercise_id`);--> statement-breakpoint
CREATE TABLE `workouts` (
	`id` text PRIMARY KEY NOT NULL,
	`day` text NOT NULL,
	`program_day_id` text,
	`template_id` text,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`notes` text,
	`energy` integer,
	`status` text DEFAULT 'in_progress' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`program_day_id`) REFERENCES `program_days`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`template_id`) REFERENCES `templates`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `workouts_day_idx` ON `workouts` (`day`);--> statement-breakpoint
CREATE INDEX `workouts_program_day_idx` ON `workouts` (`program_day_id`);--> statement-breakpoint
CREATE INDEX `workouts_template_idx` ON `workouts` (`template_id`);--> statement-breakpoint
CREATE TABLE `food_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`day` text NOT NULL,
	`meal_slot` text NOT NULL,
	`food_id` text,
	`serving_id` text,
	`quantity` real DEFAULT 1 NOT NULL,
	`grams` real,
	`protein_g` real NOT NULL,
	`kcal` real,
	`carbs_g` real,
	`fat_g` real,
	`quick_label` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`food_id`) REFERENCES `foods`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`serving_id`) REFERENCES `food_servings`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `food_entries_day_idx` ON `food_entries` (`day`);--> statement-breakpoint
CREATE INDEX `food_entries_food_idx` ON `food_entries` (`food_id`);--> statement-breakpoint
CREATE INDEX `food_entries_serving_idx` ON `food_entries` (`serving_id`);--> statement-breakpoint
CREATE TABLE `food_servings` (
	`id` text PRIMARY KEY NOT NULL,
	`food_id` text NOT NULL,
	`label` text NOT NULL,
	`grams` real NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`food_id`) REFERENCES `foods`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `food_servings_food_idx` ON `food_servings` (`food_id`);--> statement-breakpoint
CREATE TABLE `foods` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`protein_per_100g` real NOT NULL,
	`kcal_per_100g` real,
	`carbs_per_100g` real,
	`fat_per_100g` real,
	`default_serving_id` text,
	`source` text,
	`is_approx` integer DEFAULT false NOT NULL,
	`is_custom` integer DEFAULT false NOT NULL,
	`is_favorite` integer DEFAULT false NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`default_serving_id`) REFERENCES `food_servings`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `foods_default_serving_idx` ON `foods` (`default_serving_id`);--> statement-breakpoint
CREATE TABLE `meal_saved_items` (
	`id` text PRIMARY KEY NOT NULL,
	`meal_id` text NOT NULL,
	`food_id` text NOT NULL,
	`serving_id` text,
	`quantity` real DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`meal_id`) REFERENCES `meals_saved`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`food_id`) REFERENCES `foods`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`serving_id`) REFERENCES `food_servings`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `meal_saved_items_meal_idx` ON `meal_saved_items` (`meal_id`);--> statement-breakpoint
CREATE INDEX `meal_saved_items_food_idx` ON `meal_saved_items` (`food_id`);--> statement-breakpoint
CREATE INDEX `meal_saved_items_serving_idx` ON `meal_saved_items` (`serving_id`);--> statement-breakpoint
CREATE TABLE `meals_saved` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE TABLE `water_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`day` text NOT NULL,
	`ml` integer NOT NULL,
	`at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE INDEX `water_entries_day_idx` ON `water_entries` (`day`);--> statement-breakpoint
CREATE TABLE `prep_items` (
	`id` text PRIMARY KEY NOT NULL,
	`track` text NOT NULL,
	`section` text NOT NULL,
	`title` text NOT NULL,
	`status` text DEFAULT 'not_started' NOT NULL,
	`notes` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `prep_items_track_idx` ON `prep_items` (`track`);--> statement-breakpoint
CREATE TABLE `problem_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`problem_id` text NOT NULL,
	`day` text NOT NULL,
	`status` text NOT NULL,
	`language` text,
	`time_min` integer,
	`confidence` integer,
	`pattern` text,
	`notes_md` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`problem_id`) REFERENCES `problems`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `problem_logs_problem_idx` ON `problem_logs` (`problem_id`);--> statement-breakpoint
CREATE INDEX `problem_logs_day_idx` ON `problem_logs` (`day`);--> statement-breakpoint
CREATE TABLE `problem_tags` (
	`problem_id` text NOT NULL,
	`tag` text NOT NULL,
	PRIMARY KEY(`problem_id`, `tag`),
	FOREIGN KEY (`problem_id`) REFERENCES `problems`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `problem_tags_tag_idx` ON `problem_tags` (`tag`);--> statement-breakpoint
CREATE TABLE `problems` (
	`id` text PRIMARY KEY NOT NULL,
	`lc_number` integer,
	`title` text NOT NULL,
	`slug` text,
	`difficulty` text NOT NULL,
	`url` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `problems_slug_uq` ON `problems` (`slug`);--> statement-breakpoint
CREATE INDEX `problems_lc_number_idx` ON `problems` (`lc_number`);--> statement-breakpoint
CREATE TABLE `revisit_queue` (
	`id` text PRIMARY KEY NOT NULL,
	`problem_id` text NOT NULL,
	`due_day` text NOT NULL,
	`interval_days` integer DEFAULT 1 NOT NULL,
	`last_result` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`problem_id`) REFERENCES `problems`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `revisit_queue_problem_uq` ON `revisit_queue` (`problem_id`);--> statement-breakpoint
CREATE INDEX `revisit_queue_due_day_idx` ON `revisit_queue` (`due_day`);--> statement-breakpoint
CREATE TABLE `sheet_items` (
	`id` text PRIMARY KEY NOT NULL,
	`sheet_id` text NOT NULL,
	`problem_id` text NOT NULL,
	`section` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`sheet_id`) REFERENCES `sheets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`problem_id`) REFERENCES `problems`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sheet_items_sheet_idx` ON `sheet_items` (`sheet_id`);--> statement-breakpoint
CREATE INDEX `sheet_items_problem_idx` ON `sheet_items` (`problem_id`);--> statement-breakpoint
CREATE TABLE `sheets` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`tone` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `focus_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`day` text NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`minutes` integer DEFAULT 0 NOT NULL,
	`task_id` text,
	`problem_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`problem_id`) REFERENCES `problems`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `focus_sessions_day_idx` ON `focus_sessions` (`day`);--> statement-breakpoint
CREATE INDEX `focus_sessions_task_idx` ON `focus_sessions` (`task_id`);--> statement-breakpoint
CREATE INDEX `focus_sessions_problem_idx` ON `focus_sessions` (`problem_id`);--> statement-breakpoint
CREATE TABLE `habit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`habit_id` text NOT NULL,
	`day` text NOT NULL,
	`value` integer DEFAULT 1 NOT NULL,
	`is_freeze` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`habit_id`) REFERENCES `habits`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `habit_logs_habit_day_uq` ON `habit_logs` (`habit_id`,`day`);--> statement-breakpoint
CREATE INDEX `habit_logs_day_idx` ON `habit_logs` (`day`);--> statement-breakpoint
CREATE TABLE `habits` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`icon` text,
	`tone` text,
	`type` text NOT NULL,
	`target_count` integer,
	`schedule` text DEFAULT '{"kind":"daily"}' NOT NULL,
	`reminder_time` text,
	`is_habit_of_week` integer DEFAULT false NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `subtasks` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text NOT NULL,
	`title` text NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `subtasks_task_idx` ON `subtasks` (`task_id`);--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`notes` text,
	`category_id` text,
	`due_day` text,
	`due_time` text,
	`priority` text DEFAULT 'med' NOT NULL,
	`is_deadline` integer DEFAULT false NOT NULL,
	`link` text,
	`completed_at` integer,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `tasks_category_idx` ON `tasks` (`category_id`);--> statement-breakpoint
CREATE INDEX `tasks_due_day_idx` ON `tasks` (`due_day`);--> statement-breakpoint
CREATE TABLE `weekly_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`week_start_day` text NOT NULL,
	`went_well` text,
	`got_in_way` text,
	`change_next` text,
	`metrics_snapshot` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `weekly_reviews_week_start_day_unique` ON `weekly_reviews` (`week_start_day`);