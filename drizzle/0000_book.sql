CREATE TABLE books(id TEXT PRIMARY KEY, secret TEXT NOT NULL, draft TEXT NOT NULL, live TEXT);
--> statement-breakpoint
CREATE TABLE works(book TEXT NOT NULL, id TEXT NOT NULL, secret TEXT NOT NULL, draft TEXT NOT NULL, live TEXT, PRIMARY KEY(book,id));
--> statement-breakpoint
CREATE TABLE assets(book TEXT NOT NULL, id TEXT NOT NULL, owner TEXT NOT NULL, mime TEXT NOT NULL, PRIMARY KEY(book,id));
--> statement-breakpoint
CREATE TABLE comments(book TEXT NOT NULL, work TEXT NOT NULL, id TEXT NOT NULL, author TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(book,id));
