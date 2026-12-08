-- Webhook Stripe : baisse du stock après un paiement confirmé.
-- À exécuter UNE fois dans l'éditeur SQL de Supabase (tâche Odoo 03).
--
-- Retire la quantité vendue en une seule opération, sans descendre sous zéro :
-- deux paiements simultanés ne peuvent pas « voir » le même stock.
-- Un produit « sur commande » dont le stock est à 0 reste à 0.

create or replace function public.decrementer_stock(p_produit_id text, p_quantite integer)
returns integer
language sql
as $$
  update public.produits
     set quantite_disponible = greatest(coalesce(quantite_disponible, 0) - p_quantite, 0)
   where id = p_produit_id
     and p_quantite > 0
  returning quantite_disponible;
$$;

-- Par défaut, Postgres permet à tout le monde (PUBLIC) d'exécuter une fonction.
-- On réserve celle-ci au serveur du site (service_role), comme les tables.
revoke execute on function public.decrementer_stock(text, integer) from public, anon, authenticated;
grant execute on function public.decrementer_stock(text, integer) to service_role;

-- Vérification (ne modifie rien) : doit afficher une ligne, avec
-- « service_role » dans la colonne des droits.
select p.proname, p.proacl
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'decrementer_stock';
