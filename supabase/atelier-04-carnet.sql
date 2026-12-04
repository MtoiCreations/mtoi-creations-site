-- Atelier, étape 4 : carnet de commandes (commandes prises hors du site).
--
-- À exécuter une seule fois dans Supabase : SQL Editor > New query > coller > Run,
-- APRÈS atelier-01-materiaux.sql (les fonctions modifient la table materiaux).
-- Le script peut être relancé sans danger.
--
-- Table distincte de « commandes » : une commande en ligne a une adresse de
-- livraison, un paiement Stripe et des courriels automatiques ; une commande du
-- carnet a un prix qui peut venir plus tard et un paiement indépendant de son
-- avancement (payée d'avance, ou à la remise).

CREATE TABLE IF NOT EXISTS commandes_atelier (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  numero INTEGER GENERATED ALWAYS AS IDENTITY,
  client_nom TEXT NOT NULL,
  client_contact TEXT,
  date_commande DATE NOT NULL DEFAULT CURRENT_DATE,
  date_souhaitee DATE,
  articles JSONB NOT NULL DEFAULT '[]',
  statut TEXT NOT NULL DEFAULT 'recue'
    CHECK (statut IN ('recue', 'en_production', 'terminee', 'livree', 'annulee')),
  payee BOOLEAN NOT NULL DEFAULT FALSE,
  payee_le DATE,
  mode_paiement TEXT,
  -- Inventaire : vrai une fois le matériel retiré ; deduction garde ce qui a été
  -- réellement retiré, pour pouvoir le remettre si la commande est annulée.
  inventaire_deduit BOOLEAN NOT NULL DEFAULT FALSE,
  deduction JSONB,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS commandes_atelier_date_idx ON commandes_atelier (date_commande DESC);

ALTER TABLE commandes_atelier ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON commandes_atelier FROM anon, authenticated;
GRANT ALL ON commandes_atelier TO service_role;

-- Retire le matériel d'une commande de l'inventaire, en une seule transaction ;
-- une commande encore « reçue » passe « en production ». Le drapeau inventaire_deduit est posé AVANT de toucher
-- aux matériaux : deux clics simultanés ne peuvent pas retirer le tissu deux fois.
-- p_lignes : [{ "materiauId": uuid, "quantite": nombre, "nom": texte, "unite": texte }]
CREATE OR REPLACE FUNCTION atelier_deduire_inventaire(p_commande UUID, p_lignes JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  l JSONB;
  v_avant NUMERIC;
  v_retire NUMERIC;
  v_reel JSONB := '[]'::JSONB;
BEGIN
  UPDATE commandes_atelier
     SET inventaire_deduit = TRUE,
         statut = CASE WHEN statut = 'recue' THEN 'en_production' ELSE statut END,
         updated_at = NOW()
   WHERE id = p_commande AND NOT inventaire_deduit AND statut <> 'annulee';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'DEJA_DEDUIT';
  END IF;

  FOR l IN SELECT * FROM jsonb_array_elements(p_lignes) LOOP
    SELECT quantite_restante INTO v_avant
      FROM materiaux WHERE id = (l->>'materiauId')::UUID FOR UPDATE;
    CONTINUE WHEN NOT FOUND;
    -- On ne descend jamais sous zéro ; on garde ce qui a vraiment été retiré.
    v_retire := LEAST(v_avant, (l->>'quantite')::NUMERIC);
    UPDATE materiaux
       SET quantite_restante = v_avant - v_retire, updated_at = NOW()
     WHERE id = (l->>'materiauId')::UUID;
    v_reel := v_reel || jsonb_build_object(
      'materiauId', l->>'materiauId',
      'quantite', v_retire,
      'nom', l->>'nom',
      'unite', l->>'unite'
    );
  END LOOP;

  UPDATE commandes_atelier SET deduction = v_reel WHERE id = p_commande;
  RETURN v_reel;
END;
$$;

-- Remet dans l'inventaire ce qui avait été retiré (commande annulée avant la coupe).
CREATE OR REPLACE FUNCTION atelier_restaurer_inventaire(p_commande UUID)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  l JSONB;
  v_deduction JSONB;
BEGIN
  SELECT deduction INTO v_deduction
    FROM commandes_atelier WHERE id = p_commande AND inventaire_deduit FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'RIEN_A_RESTAURER';
  END IF;

  FOR l IN SELECT * FROM jsonb_array_elements(COALESCE(v_deduction, '[]'::JSONB)) LOOP
    UPDATE materiaux
       SET quantite_restante = LEAST(quantite_achetee, quantite_restante + (l->>'quantite')::NUMERIC),
           updated_at = NOW()
     WHERE id = (l->>'materiauId')::UUID;
  END LOOP;

  UPDATE commandes_atelier
     SET inventaire_deduit = FALSE, deduction = NULL, updated_at = NOW()
   WHERE id = p_commande;
END;
$$;

-- Une fonction est exécutable par tous (PUBLIC) par défaut : on la réserve au serveur.
REVOKE ALL ON FUNCTION atelier_deduire_inventaire(UUID, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION atelier_restaurer_inventaire(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION atelier_deduire_inventaire(UUID, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION atelier_restaurer_inventaire(UUID) TO service_role;
