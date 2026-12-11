import { supabaseAdmin } from "@/lib/supabase";
import type {
  CommandeAtelier,
  CommandeAtelierSaisie,
  LigneDeduction,
  StatutAtelier,
} from "@/lib/carnetCalculs";

// Accès à la table « commandes_atelier » (supabase/atelier-04-carnet.sql), côté
// serveur seulement. Le retrait et la remise en inventaire passent par des
// fonctions SQL, chacune en une seule transaction.

interface CommandeAtelierDB {
  id: string;
  numero: number;
  client_nom: string;
  client_contact: string | null;
  date_commande: string;
  date_souhaitee: string | null;
  articles: CommandeAtelier["articles"] | null;
  statut: StatutAtelier;
  payee: boolean;
  payee_le: string | null;
  mode_paiement: string | null;
  inventaire_deduit: boolean;
  deduction: LigneDeduction[] | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

function versCommande(row: CommandeAtelierDB): CommandeAtelier {
  return {
    id: row.id,
    numero: row.numero,
    clientNom: row.client_nom,
    clientContact: row.client_contact ?? undefined,
    dateCommande: row.date_commande,
    dateSouhaitee: row.date_souhaitee ?? undefined,
    articles: row.articles ?? [],
    statut: row.statut,
    payee: row.payee,
    payeeLe: row.payee_le ?? undefined,
    modePaiement: row.mode_paiement ?? undefined,
    inventaireDeduit: row.inventaire_deduit,
    deduction: row.deduction ?? undefined,
    notes: row.notes ?? undefined,
    dateCreation: row.created_at,
    dateModification: row.updated_at,
  };
}

function versLigne(s: CommandeAtelierSaisie) {
  return {
    client_nom: s.clientNom,
    client_contact: s.clientContact ?? null,
    date_commande: s.dateCommande,
    date_souhaitee: s.dateSouhaitee ?? null,
    articles: s.articles,
    notes: s.notes ?? null,
  };
}

export async function getCommandesAtelier(): Promise<CommandeAtelier[]> {
  const { data, error } = await supabaseAdmin
    .from("commandes_atelier")
    .select("*")
    .order("date_commande", { ascending: false })
    .order("numero", { ascending: false });
  if (error) throw error;
  return (data as CommandeAtelierDB[]).map(versCommande);
}

export async function getCommandeAtelierById(id: string): Promise<CommandeAtelier | undefined> {
  const { data, error } = await supabaseAdmin.from("commandes_atelier").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? versCommande(data as CommandeAtelierDB) : undefined;
}

export async function creerCommandeAtelier(s: CommandeAtelierSaisie): Promise<CommandeAtelier> {
  const { data, error } = await supabaseAdmin.from("commandes_atelier").insert([versLigne(s)]).select().single();
  if (error) throw error;
  return versCommande(data as CommandeAtelierDB);
}

export async function modifierCommandeAtelier(id: string, s: CommandeAtelierSaisie): Promise<CommandeAtelier | undefined> {
  const { data, error } = await supabaseAdmin
    .from("commandes_atelier")
    .update({ ...versLigne(s), updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .maybeSingle();
  if (error) throw error;
  return data ? versCommande(data as CommandeAtelierDB) : undefined;
}

export async function changerStatutAtelier(id: string, statut: StatutAtelier): Promise<void> {
  const { error } = await supabaseAdmin
    .from("commandes_atelier")
    .update({ statut, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function changerPaiementAtelier(
  id: string,
  p: { payee: boolean; payeeLe?: string; modePaiement?: string }
): Promise<void> {
  const { error } = await supabaseAdmin
    .from("commandes_atelier")
    .update({
      payee: p.payee,
      payee_le: p.payee ? p.payeeLe ?? new Date().toISOString().slice(0, 10) : null,
      mode_paiement: p.payee ? p.modePaiement ?? null : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw error;
}

// Retire le matériel et passe la commande « en production ». Renvoie false si
// l'inventaire avait déjà été retiré (double clic, ou deux appareils).
export async function deduireInventaire(id: string, lignes: LigneDeduction[]): Promise<boolean> {
  const { error } = await supabaseAdmin.rpc("atelier_deduire_inventaire", { p_commande: id, p_lignes: lignes });
  if (error) {
    if (error.message?.includes("DEJA_DEDUIT")) return false;
    throw error;
  }
  return true;
}

export async function restaurerInventaire(id: string): Promise<boolean> {
  const { error } = await supabaseAdmin.rpc("atelier_restaurer_inventaire", { p_commande: id });
  if (error) {
    if (error.message?.includes("RIEN_A_RESTAURER")) return false;
    throw error;
  }
  return true;
}

export async function supprimerCommandeAtelier(id: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from("commandes_atelier").delete().eq("id", id).select("id");
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}
