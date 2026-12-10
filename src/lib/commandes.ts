import { supabaseAdmin } from "@/lib/supabase";
import { Commande, ClientCommande, CartItem, StatutCommande } from "@/types";

// Ligne brute de la table "commandes" (snake_case, colonnes JSONB
// renvoyées déjà parsées par supabase-js).
export interface CommandeDB {
  id: string;
  numero_commande: string;
  statut: StatutCommande;
  client: ClientCommande;
  articles: CartItem[];
  sous_total: number;
  frais_livraison: number;
  total: number;
  note: string | null;
  paiement_stripe: boolean;
  numero_suivi: string | null;
  transporteur: string | null;
  created_at: string;
  updated_at: string;
}

export interface NouvelleCommande {
  numeroCommande: string;
  statut?: StatutCommande;
  client: ClientCommande;
  articles: CartItem[];
  sousTotal: number;
  fraisLivraison: number;
  total: number;
  note?: string;
  paiementStripe?: boolean;
}

function mapCommandeDB(row: CommandeDB): Commande {
  return {
    id: row.id,
    numeroCommande: row.numero_commande,
    dateCreation: row.created_at,
    dateModification: row.updated_at,
    statut: row.statut,
    client: row.client,
    articles: row.articles || [],
    sousTotal: row.sous_total,
    fraisLivraison: row.frais_livraison,
    total: row.total,
    note: row.note || undefined,
    paiementStripe: row.paiement_stripe || undefined,
    numeroSuivi: row.numero_suivi || undefined,
    transporteur: row.transporteur || undefined,
  };
}

export async function getCommandes(): Promise<Commande[]> {
  const { data, error } = await supabaseAdmin
    .from("commandes")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data as CommandeDB[]).map(mapCommandeDB);
}

export async function getCommandeById(id: string): Promise<Commande | undefined> {
  const { data, error } = await supabaseAdmin
    .from("commandes")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  if (!data) return undefined;

  return mapCommandeDB(data as CommandeDB);
}

export async function creerCommande(nouvelleCommande: NouvelleCommande): Promise<Commande> {
  const nouvelleLigne = {
    numero_commande: nouvelleCommande.numeroCommande,
    statut: nouvelleCommande.statut || "en_attente",
    client: nouvelleCommande.client,
    articles: nouvelleCommande.articles,
    sous_total: nouvelleCommande.sousTotal,
    frais_livraison: nouvelleCommande.fraisLivraison,
    total: nouvelleCommande.total,
    note: nouvelleCommande.note || null,
    paiement_stripe: nouvelleCommande.paiementStripe || false,
  };

  const { data, error } = await supabaseAdmin
    .from("commandes")
    .insert([nouvelleLigne])
    .select()
    .single();

  if (error) throw error;

  return mapCommandeDB(data as CommandeDB);
}

// Change le statut seulement si la commande est encore dans le statut attendu,
// en une seule requête. Retourne la commande modifiée, ou undefined si elle
// n'était plus dans ce statut (déjà traitée) ou n'existe pas. Sert au webhook
// Stripe : un même événement reçu deux fois ne déclenche le traitement qu'une fois.
export async function passerDeStatut(
  id: string,
  statutAttendu: StatutCommande,
  nouveauStatut: StatutCommande
): Promise<Commande | undefined> {
  const { data, error } = await supabaseAdmin
    .from("commandes")
    .update({ statut: nouveauStatut, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("statut", statutAttendu)
    .select();

  if (error) throw error;
  const lignes = (data || []) as CommandeDB[];
  return lignes.length > 0 ? mapCommandeDB(lignes[0]) : undefined;
}

// Passe une commande à « annulee » quel que soit son statut actuel, sauf si elle
// l'est déjà. Retourne la commande modifiée, ou undefined si rien n'a changé.
// Sert au remboursement complet reçu par le webhook Stripe.
export async function annulerCommande(id: string): Promise<Commande | undefined> {
  const { data, error } = await supabaseAdmin
    .from("commandes")
    .update({ statut: "annulee", updated_at: new Date().toISOString() })
    .eq("id", id)
    .neq("statut", "annulee")
    .select();

  if (error) throw error;
  const lignes = (data || []) as CommandeDB[];
  return lignes.length > 0 ? mapCommandeDB(lignes[0]) : undefined;
}

// Annule les commandes par carte restées « en_attente » depuis plus de `heures`.
// Normalement, Stripe envoie checkout.session.expired après 31 minutes et le webhook
// les annule ; ceci rattrape un événement perdu. Retourne le nombre de commandes annulées.
export async function annulerCommandesEnAttentePerimees(heures = 24): Promise<number> {
  const limite = new Date(Date.now() - heures * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabaseAdmin
    .from("commandes")
    .update({ statut: "annulee", updated_at: new Date().toISOString() })
    .eq("statut", "en_attente")
    .eq("paiement_stripe", true)
    .lt("created_at", limite)
    .select("numero_commande");

  if (error) throw error;
  const annulees = (data || []) as { numero_commande: string }[];
  if (annulees.length > 0) {
    console.info(
      `Commandes en attente depuis plus de ${heures} h annulées : ${annulees.map((c) => c.numero_commande).join(", ")}`
    );
  }
  return annulees.length;
}

// Baisse le stock d'un produit par la fonction SQL decrementer_stock
// (voir supabase/decrementer-stock.sql), sans descendre sous zéro.
export async function decrementerStock(produitId: string, quantite: number): Promise<void> {
  const { error } = await supabaseAdmin.rpc("decrementer_stock", {
    p_produit_id: produitId,
    p_quantite: quantite,
  });
  if (error) throw error;
}

export async function mettreAJourStatut(
  id: string,
  statut: StatutCommande,
  options?: { numeroSuivi?: string; transporteur?: string }
): Promise<Commande> {
  const updates: Record<string, unknown> = {
    statut,
    updated_at: new Date().toISOString(),
  };

  if (options?.numeroSuivi !== undefined) updates.numero_suivi = options.numeroSuivi;
  if (options?.transporteur !== undefined) updates.transporteur = options.transporteur;

  const { data, error } = await supabaseAdmin
    .from("commandes")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;

  return mapCommandeDB(data as CommandeDB);
}
