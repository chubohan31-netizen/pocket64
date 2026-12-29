CREATE TABLE accounts (
 id TEXT PRIMARY KEY, login TEXT UNIQUE NOT NULL, nick TEXT NOT NULL, avatar INTEGER NOT NULL,
 salt TEXT NOT NULL, verifier TEXT NOT NULL, created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE sessions (token TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX account_posts ON posts(author,created);
--> statement-breakpoint
CREATE INDEX account_likes ON likes(author);
--> statement-breakpoint
CREATE INDEX account_sessions ON sessions(account);
