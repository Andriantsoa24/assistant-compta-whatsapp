-- Sprint 4 : schema initial.
-- Fichier ASCII pour eviter tout probleme d'encodage avec psql.
-- "IF NOT EXISTS" rend le fichier reexecutable sans tout casser.

-- 1. Les utilisateurs, identifies par leur numero WhatsApp.
CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  phone VARCHAR(32) NOT NULL UNIQUE,
  language VARCHAR(2) NOT NULL DEFAULT 'mg' CHECK (language IN ('mg', 'fr')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Les operations comptables.
-- status = 'pending' tant que l'utilisateur n'a pas confirme.
CREATE TABLE IF NOT EXISTS transactions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  message_id VARCHAR(128) UNIQUE,
  kind VARCHAR(16) NOT NULL CHECK (kind IN ('expense', 'income')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  currency VARCHAR(3) NOT NULL DEFAULT 'MGA',
  category VARCHAR(64),
  description TEXT,
  raw_text TEXT,
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_at TIMESTAMPTZ
);

-- 3. Index pour retrouver vite les operations d'un utilisateur.
CREATE INDEX IF NOT EXISTS idx_transactions_user_created
  ON transactions (user_id, created_at DESC);
