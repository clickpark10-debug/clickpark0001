ALTER TABLE class_login ADD COLUMN school TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE class_login ADD COLUMN classroom TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE class_login ADD COLUMN role TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE class_login ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
--> statement-breakpoint
ALTER TABLE class_login ADD COLUMN activity INTEGER;
