-- Atelier, étape 2 : patrons (pièces, fournitures, procédure de montage).
--
-- À exécuter une seule fois dans Supabase : SQL Editor > New query > coller > Run.
-- Le script peut être relancé sans danger (IF NOT EXISTS).
--
-- Les pièces, les fournitures et les étapes sont des listes ordonnées, toujours lues
-- et écrites avec le patron : elles vivent en JSONB plutôt que dans des tables à part.
-- Les dimensions des pièces sont en centimètres ; unite_mesure ne sert qu'à
-- l'affichage (la couturière peut travailler en pouces).
--
-- produit_id renvoie à produits.id sans clé étrangère : un patron peut exister avant
-- que le produit soit mis en ligne, et un produit supprimé ne doit pas effacer le patron.

CREATE TABLE IF NOT EXISTS patrons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nom TEXT NOT NULL,
  origine TEXT NOT NULL DEFAULT 'cree' CHECK (origine IN ('cree', 'achete')),
  produit_id TEXT,
  description TEXT,
  unite_mesure TEXT NOT NULL DEFAULT 'cm' CHECK (unite_mesure IN ('cm', 'po')),
  photos TEXT[] NOT NULL DEFAULT '{}',
  pieces JSONB NOT NULL DEFAULT '[]',
  fournitures JSONB NOT NULL DEFAULT '[]',
  etapes JSONB NOT NULL DEFAULT '[]',
  notes TEXT,
  temps_unitaire_min INTEGER CHECK (temps_unitaire_min >= 0),
  temps_lot_min INTEGER CHECK (temps_lot_min >= 0),
  taille_lot INTEGER CHECK (taille_lot >= 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS patrons_nom_idx ON patrons (nom);

-- Fermé au navigateur, comme materiaux et commandes.
ALTER TABLE patrons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON patrons FROM anon, authenticated;
GRANT ALL ON patrons TO service_role;
