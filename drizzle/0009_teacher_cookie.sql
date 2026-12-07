DELETE FROM class_sessions;
--> statement-breakpoint
UPDATE books SET secret=lower(hex(randomblob(32)));
--> statement-breakpoint
ALTER TABLE student_access ADD COLUMN reveal TEXT;
