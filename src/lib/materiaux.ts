import { supabaseAdmin } from "@/lib/supabase";
import type { Materiau, MateriauSaisie, TypeMateriau } from "@/lib/materiauxCalculs";

// Accès à la table « materiaux » (supabase/atelier-01-materiaux.sql), côté
// serveur seulement : RLS fermé, clé service_role, comme src/lib/commandes.ts.

interface MateriauDB {
  id: string;
  type: TypeMateriau;
  nom: string;
  categorie: string | null;
  couleur: string | null;
  fournisseur: string | null;
  date_achat: string | null;
  photo: string | null;
  prix_paye_cents: number;
  laize_cm: number | string | null;
  unite: string;
  quantite_achetee: number | string;
  quantite_restante: number | string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

// Les colonnes NUMERIC peuvent arriver en chaîne selon la version de PostgREST.
function num(v: number | string | null): number | undefined {
  if (v === null || v === undefined) return undefined;
  const n = typeof v === "number" ? v : parseFloat(v);
  return Number.isFinite(n) ? n : undefined;
}

function versMateriau(row: MateriauDB): Materiau {
  return {
    id: row.id,
    type: row.type,
    nom: row.nom,
    categorie: row.categorie ?? undefined,
    couleur: row.couleur ?? undefined,
    fournisseur: row.fournisseur ?? undefined,
    dateAchat: row.date_achat ?? undefined,
    photo: row.photo ?? undefined,
    prixPayeCents: row.prix_paye_cents,
    laizeCm: num(row.laize_cm),
    unite: row.unite,
    quantiteAchetee: num(row.quantite_achetee) ?? 0,
    quantiteRestante: num(row.quantite_restante) ?? 0,
    notes: row.notes ?? undefined,
    dateCreation: row.created_at,
    dateModification: row.updated_at,
  };
}

function versLigne(s: MateriauSaisie) {
  return {
    type: s.type,
    nom: s.nom,
    categorie: s.categorie ?? null,
    couleur: s.couleur ?? null,
    fournisseur: s.fournisseur ?? null,
    date_achat: s.dateAchat ?? null,
    photo: s.photo ?? null,
    prix_paye_cents: s.prixPayeCents,
    laize_cm: s.type === "tissu" ? s.laizeCm ?? null : null,
    unite: s.unite,
    quantite_achetee: s.quantiteAchetee,
    quantite_restante: s.quantiteRestante,
    notes: s.notes ?? null,
  };
}

export async function getMateriaux(): Promise<Materiau[]> {
  const { data, error } = await supabaseAdmin
    .from("materiaux")
    .select("*")
    .order("type", { ascending: false })
    .order("nom", { ascending: true });
  if (error) throw error;
  return (data as MateriauDB[]).map(versMateriau);
}

export async function getMateriauById(id: string): Promise<Materiau | undefined> {
  const { data, error } = await supabaseAdmin.from("materiaux").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? versMateriau(data as MateriauDB) : undefined;
}

export async function creerMateriau(s: MateriauSaisie): Promise<Materiau> {
  const { data, error } = await supabaseAdmin.from("materiaux").insert([versLigne(s)]).select().single();
  if (error) throw error;
  return versMateriau(data as MateriauDB);
}

export async function modifierMateriau(id: string, s: MateriauSaisie): Promise<Materiau | undefined> {
  const { data, error } = await supabaseAdmin
    .from("materiaux")
    .update({ ...versLigne(s), updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .maybeSingle();
  if (error) throw error;
  return data ? versMateriau(data as MateriauDB) : undefined;
}

export async function supprimerMateriau(id: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from("materiaux").delete().eq("id", id).select("id");
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

// Un identifiant mal formé ferait échouer PostgreSQL (uuid invalide) : on le
// traite comme « introuvable » plutôt que comme une erreur serveur.
export function estUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}
