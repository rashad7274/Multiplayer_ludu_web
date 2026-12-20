BEGIN;
CREATE SCHEMA IF NOT EXISTS ludu;
REVOKE ALL ON SCHEMA ludu FROM PUBLIC;

CREATE TABLE IF NOT EXISTS ludu.rooms (
  id text PRIMARY KEY,
  host text NOT NULL,
  guest text,
  version integer NOT NULL,
  state text NOT NULL,
  updated bigint NOT NULL,
  started integer NOT NULL DEFAULT 0 CHECK (started IN (0, 1)),
  roster text
);
CREATE INDEX IF NOT EXISTS rooms_updated_idx ON ludu.rooms(updated);
CREATE TABLE IF NOT EXISTS ludu.presence (
  room text REFERENCES ludu.rooms(id) ON DELETE CASCADE,
  seat integer NOT NULL,
  seen bigint NOT NULL,
  PRIMARY KEY (room, seat)
);
ALTER TABLE ludu.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE ludu.presence ENABLE ROW LEVEL SECURITY;
COMMIT;
