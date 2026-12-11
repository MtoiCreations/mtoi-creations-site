-- Atelier, étape 1 : matériel et inventaire (tissus et fournitures).
--
-- À exécuter une seule fois dans Supabase : SQL Editor > New query > coller > Run.
-- Le script peut être relancé sans danger (IF NOT EXISTS).
--
-- Une ligne = un achat. Un même tissu racheté plus tard à un autre prix devient
-- une nouvelle ligne : c'est ce qui garde le coût de revient exact.
--
-- Unités enregistrées :
--   - tissu      : laize (largeur) et longueurs en centimètres, unite = 'cm'
--   - fourniture : quantités dans l'unité choisie (unité, cm, m, paquet, ...)
--   - prix       : en cents (entier), comme le reste du site (src/lib/tarifs.ts)

CREATE TABLE IF NOT EXISTS materiaux (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL CHECK (type IN ('tissu', 'fourniture')),
  nom TEXT NOT NULL,
  categorie TEXT,
  couleur TEXT,
  fournisseur TEXT,
  date_achat DATE,
  photo TEXT,
  prix_paye_cents INTEGER NOT NULL DEFAULT 0 CHECK (prix_paye_cents >= 0),
  laize_cm NUMERIC(8, 2),
  unite TEXT NOT NULL,
  quantite_achetee NUMERIC(10, 2) NOT NULL CHECK (quantite_achetee > 0),
  quantite_restante NUMERIC(10, 2) NOT NULL CHECK (quantite_restante >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT materiaux_tissu_laize CHECK (
    type <> 'tissu' OR (laize_cm > 0 AND unite = 'cm')
  )
);

CREATE INDEX IF NOT EXISTS materiaux_type_nom_idx ON materiaux (type, nom);

-- Même règle que la table commandes : RLS activé sans aucune politique, donc
-- fermé au navigateur. Seul le serveur (clé service_role) y accède, à travers
-- les routes /api/admin/materiaux protégées par le mot de passe admin.
ALTER TABLE materiaux ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON materiaux FROM anon, authenticated;
GRANT ALL ON materiaux TO service_role;
