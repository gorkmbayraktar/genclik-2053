-- Tablolar "app" şemasındadır; Supabase'in herkese açık veri API'si bu şemayı göstermez.
CREATE SCHEMA IF NOT EXISTS app;
REVOKE ALL ON SCHEMA app FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS app.users(
  id text PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE, password text NOT NULL,
  is_admin boolean NOT NULL DEFAULT false, created bigint NOT NULL);
CREATE TABLE IF NOT EXISTS app.sessions(
  token text PRIMARY KEY, user_id text NOT NULL REFERENCES app.users(id) ON DELETE CASCADE, expires bigint NOT NULL);
CREATE TABLE IF NOT EXISTS app.teams(
  id text PRIMARY KEY, name text NOT NULL, logo text NOT NULL, portrait text NOT NULL, captain_name text,
  captain text NOT NULL UNIQUE REFERENCES app.users(id) ON DELETE CASCADE, created bigint NOT NULL);
CREATE TABLE IF NOT EXISTS app.roster(
  id text PRIMARY KEY, team text NOT NULL REFERENCES app.teams(id) ON DELETE CASCADE,
  name text NOT NULL, portrait text NOT NULL, created bigint NOT NULL);
-- LinkedIn adresleri (boş metin: link yok).
ALTER TABLE app.teams ADD COLUMN IF NOT EXISTS captain_linkedin text NOT NULL DEFAULT '';
ALTER TABLE app.roster ADD COLUMN IF NOT EXISTS linkedin text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS app.photos(
  id text PRIMARY KEY, caption text NOT NULL, image text NOT NULL, created bigint NOT NULL);
CREATE TABLE IF NOT EXISTS app.password_resets(
  user_id text PRIMARY KEY REFERENCES app.users(id) ON DELETE CASCADE, nonce text NOT NULL, proof text NOT NULL,
  issued bigint NOT NULL, expires bigint NOT NULL, attempts int NOT NULL);
CREATE TABLE IF NOT EXISTS app.banned(email text PRIMARY KEY, created bigint NOT NULL);
CREATE TABLE IF NOT EXISTS app.hits(key text NOT NULL, at bigint NOT NULL);
CREATE INDEX IF NOT EXISTS hits_key ON app.hits(key, at);

-- Galeride gösterilen küçük resim (boş: eski fotoğraf, büyüğü gösterilir).
ALTER TABLE app.photos ADD COLUMN IF NOT EXISTS thumb text NOT NULL DEFAULT '';

ALTER TABLE app.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.roster ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.password_resets ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.banned ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.hits ENABLE ROW LEVEL SECURITY;
