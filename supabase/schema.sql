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
CREATE TABLE IF NOT EXISTS ludu.players (
  id text PRIMARY KEY,
  username text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  nickname text NOT NULL,
  avatar integer NOT NULL CHECK (avatar BETWEEN 0 AND 7)
);
CREATE TABLE IF NOT EXISTS ludu.sessions (
  digest text PRIMARY KEY,
  player text NOT NULL REFERENCES ludu.players(id) ON DELETE CASCADE,
  expires bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON ludu.sessions(expires);
CREATE TABLE IF NOT EXISTS ludu.results (
  game text NOT NULL,
  player text NOT NULL REFERENCES ludu.players(id) ON DELETE CASCADE,
  finished bigint NOT NULL,
  mode text NOT NULL,
  color integer NOT NULL,
  placement integer NOT NULL,
  participants integer NOT NULL,
  ranked integer NOT NULL,
  PRIMARY KEY(game,player)
);
CREATE INDEX IF NOT EXISTS results_player ON ludu.results(player,finished);
ALTER TABLE ludu.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE ludu.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ludu.results ENABLE ROW LEVEL SECURITY;
COMMIT;
