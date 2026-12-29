CREATE TABLE posts (
 id TEXT PRIMARY KEY, author TEXT NOT NULL, nick TEXT NOT NULL, avatar INTEGER NOT NULL,
 title TEXT NOT NULL, model TEXT NOT NULL, brand TEXT NOT NULL, category TEXT NOT NULL,
 caption TEXT NOT NULL, shape TEXT NOT NULL, paint TEXT NOT NULL, ratio REAL NOT NULL, created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX recent_posts ON posts(created DESC);
--> statement-breakpoint
CREATE TABLE comments (id TEXT PRIMARY KEY, post TEXT NOT NULL, author TEXT NOT NULL, nick TEXT NOT NULL, avatar INTEGER NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX recent_comments ON comments(post,created DESC);
--> statement-breakpoint
CREATE TABLE likes (post TEXT NOT NULL, author TEXT NOT NULL, PRIMARY KEY(post,author));
--> statement-breakpoint
CREATE TABLE limits (k TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE reports (post TEXT NOT NULL, author TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(post,author));
