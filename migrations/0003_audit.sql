CREATE TABLE IF NOT EXISTS audit_log (
 sequence INTEGER PRIMARY KEY,
 collection TEXT NOT NULL,
 record_id TEXT NOT NULL,
 version INTEGER NOT NULL,
 actor TEXT NOT NULL,
 operation TEXT NOT NULL,
 occurred_at TEXT NOT NULL,
 UNIQUE(collection,record_id,version)
) STRICT;
-- statement
CREATE TABLE IF NOT EXISTS revisions (
 sequence INTEGER PRIMARY KEY REFERENCES audit_log(sequence),
 data TEXT NOT NULL CHECK(json_valid(data))
) STRICT;
-- statement
CREATE TRIGGER IF NOT EXISTS audit_insert AFTER INSERT ON records
BEGIN
 INSERT INTO audit_log(collection,record_id,version,actor,operation,occurred_at)
 VALUES(NEW.collection,NEW.id,NEW.version,NEW.createdBy,'create',NEW.createdAt);
 INSERT INTO revisions(sequence,data) VALUES(last_insert_rowid(),NEW.data);
END;
-- statement
CREATE TRIGGER IF NOT EXISTS audit_update AFTER UPDATE ON records
BEGIN
 INSERT INTO audit_log(collection,record_id,version,actor,operation,occurred_at)
 VALUES(NEW.collection,NEW.id,NEW.version,NEW.updatedBy,'update',NEW.updatedAt);
 INSERT INTO revisions(sequence,data) VALUES(last_insert_rowid(),NEW.data);
END;
-- statement
CREATE TRIGGER IF NOT EXISTS audit_cancel AFTER INSERT ON seat_returns
BEGIN
 INSERT INTO audit_log(collection,record_id,version,actor,operation,occurred_at)
 VALUES('reservations',NEW.reservation_id,1,NEW.actor,NEW.operation,NEW.created_at);
END;
