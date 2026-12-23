CREATE TABLE IF NOT EXISTS sessions (
 id TEXT PRIMARY KEY,
 capacity INTEGER NOT NULL CHECK(capacity >= 0),
 available INTEGER NOT NULL CHECK(available BETWEEN 0 AND capacity)
) STRICT;
CREATE TABLE IF NOT EXISTS reservations (
 id TEXT PRIMARY KEY,
 session_id TEXT NOT NULL REFERENCES sessions(id),
 quantity INTEGER NOT NULL CHECK(quantity > 0),
 state TEXT NOT NULL CHECK(state IN ('active','cancelled'))
) STRICT;
CREATE TABLE IF NOT EXISTS seat_returns (
 event_id TEXT PRIMARY KEY,
 reservation_id TEXT NOT NULL UNIQUE REFERENCES reservations(id),
 session_id TEXT NOT NULL REFERENCES sessions(id),
 quantity INTEGER NOT NULL CHECK(quantity > 0),
 actor TEXT NOT NULL,
 operation TEXT NOT NULL,
 request_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(actor,operation,request_id)
) STRICT;
CREATE TABLE IF NOT EXISTS outbox (
 event_id TEXT PRIMARY KEY REFERENCES seat_returns(event_id),
 kind TEXT NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0,
 lease_until INTEGER NOT NULL DEFAULT 0,
 delivered_at INTEGER
) STRICT;
