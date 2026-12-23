CREATE TABLE IF NOT EXISTS records (
  collection TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL CHECK(json_valid(data)),
  version INTEGER NOT NULL CHECK(version > 0),
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  createdBy TEXT NOT NULL,
  updatedBy TEXT NOT NULL,
  PRIMARY KEY(collection, id)
);
CREATE INDEX IF NOT EXISTS records_recent ON records(collection, createdAt DESC, id DESC);
CREATE INDEX IF NOT EXISTS records_assignee ON records(collection, json_extract(data,'$.assignedTo'), createdAt DESC, id DESC);
