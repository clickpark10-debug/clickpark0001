ALTER TABLE student_access ADD COLUMN roster TEXT;
--> statement-breakpoint
CREATE TABLE student_entry_attempts(book TEXT NOT NULL, source TEXT NOT NULL, attempts INTEGER NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(book,source));
