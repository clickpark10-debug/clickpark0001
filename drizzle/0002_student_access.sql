CREATE TABLE student_access (book TEXT PRIMARY KEY, salt TEXT NOT NULL, verifier TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE student_members (book TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, secret TEXT NOT NULL, PRIMARY KEY(book,id), UNIQUE(book,name), UNIQUE(book,secret));
--> statement-breakpoint
ALTER TABLE comments ADD COLUMN member TEXT;
