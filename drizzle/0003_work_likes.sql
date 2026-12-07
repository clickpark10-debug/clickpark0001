CREATE TABLE work_likes (
  book TEXT NOT NULL, work TEXT NOT NULL, visitor TEXT NOT NULL,
  PRIMARY KEY(book,work,visitor)
);
