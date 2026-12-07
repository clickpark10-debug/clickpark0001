CREATE TABLE class_login (
  handle TEXT PRIMARY KEY,
  book TEXT UNIQUE NOT NULL,
  salt TEXT NOT NULL,
  verifier TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  window_until INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE class_sessions (
  secret TEXT PRIMARY KEY,
  book TEXT NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX class_sessions_book ON class_sessions(book, expires);
