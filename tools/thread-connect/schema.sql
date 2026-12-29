-- No bearer codes, provider tokens, links, or reading history.
CREATE TABLE IF NOT EXISTS links (
  account TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  toolkit TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS owner_links ON links(owner, account);
CREATE TABLE IF NOT EXISTS usage (
  month TEXT NOT NULL,
  owner TEXT NOT NULL,
  used INTEGER NOT NULL,
  PRIMARY KEY(month, owner)
);
