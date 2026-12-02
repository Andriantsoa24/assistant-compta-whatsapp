-- Sprint 8 : attentes de confirmation persistantes.
-- Une seule operation en attente par numero WhatsApp : le telephone est la cle.
-- "payload" garde le resultat de l'analyse (JSON), "raw_text" garde le message d'origine.

CREATE TABLE IF NOT EXISTS pending_operations (
  phone VARCHAR(32) PRIMARY KEY,
  payload JSONB NOT NULL,
  raw_text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pending_created ON pending_operations(created_at);
