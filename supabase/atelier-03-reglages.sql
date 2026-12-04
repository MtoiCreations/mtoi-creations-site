-- Atelier, étape 3 : réglages privés de l'atelier (taux horaire).
--
-- À exécuter une seule fois dans Supabase : SQL Editor > New query > coller > Run.
-- Le script peut être relancé sans danger.
--
-- Table distincte de « settings » : GET /api/settings est public, alors que le
-- taux horaire ne regarde que la propriétaire.

CREATE TABLE IF NOT EXISTS atelier_reglages (
  id TEXT PRIMARY KEY DEFAULT 'global' CHECK (id = 'global'),
  taux_horaire_cents INTEGER NOT NULL DEFAULT 1500 CHECK (taux_horaire_cents >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO atelier_reglages (id) VALUES ('global') ON CONFLICT (id) DO NOTHING;

ALTER TABLE atelier_reglages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON atelier_reglages FROM anon, authenticated;
GRANT ALL ON atelier_reglages TO service_role;
