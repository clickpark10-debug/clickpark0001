CREATE TABLE student_sessions (
  book TEXT NOT NULL,
  secret TEXT NOT NULL,
  member TEXT NOT NULL,
  expires INTEGER NOT NULL,
  PRIMARY KEY (book,secret)
);
--> statement-breakpoint
CREATE INDEX student_sessions_expiration ON student_sessions(book,member,expires);
