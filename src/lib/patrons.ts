import { supabaseAdmin } from "@/lib/supabase";
import type { Patron, PatronSaisie } from "@/lib/patronsCalculs";

// Accès à la table « patrons » (supabase/atelier-02-patrons.sql), côté serveur
// seulement : RLS fermé, clé service_role, comme src/lib/materiaux.ts.

interface PatronDB {
  id: string;
  nom: string;
  origine: Patron["origine"];
  produit_id: string | null;
  description: string | null;
  unite_mesure: Patron["uniteMesure"];
  photos: string[] | null;
  pieces: Patron["pieces"] | null;
  fournitures: Patron["fournitures"] | null;
  etapes: Patron["etapes"] | null;
  notes: string | null;
  temps_unitaire_min: number | null;
  temps_lot_min: number | null;
  taille_lot: number | null;
  created_at: string;
  updated_at: string;
}

function versPatron(row: PatronDB): Patron {
  return {
    id: row.id,
    nom: row.nom,
    origine: row.origine,
    produitId: row.produit_id ?? undefined,
    description: row.description ?? undefined,
    uniteMesure: row.unite_mesure,
    photos: row.photos ?? [],
    pieces: row.pieces ?? [],
    fournitures: row.fournitures ?? [],
    etapes: row.etapes ?? [],
    notes: row.notes ?? undefined,
    tempsUnitaireMin: row.temps_unitaire_min ?? undefined,
    tempsLotMin: row.temps_lot_min ?? undefined,
    tailleLot: row.taille_lot ?? undefined,
    dateCreation: row.created_at,
    dateModification: row.updated_at,
  };
}

function versLigne(s: PatronSaisie) {
  return {
    nom: s.nom,
    origine: s.origine,
    produit_id: s.produitId ?? null,
    description: s.description ?? null,
    unite_mesure: s.uniteMesure,
    photos: s.photos,
    pieces: s.pieces,
    fournitures: s.fournitures,
    etapes: s.etapes,
    notes: s.notes ?? null,
    temps_unitaire_min: s.tempsUnitaireMin ?? null,
    temps_lot_min: s.tempsLotMin ?? null,
    taille_lot: s.tailleLot ?? null,
  };
}

export async function getPatrons(): Promise<Patron[]> {
  const { data, error } = await supabaseAdmin.from("patrons").select("*").order("nom", { ascending: true });
  if (error) throw error;
  return (data as PatronDB[]).map(versPatron);
}

export async function getPatronById(id: string): Promise<Patron | undefined> {
  const { data, error } = await supabaseAdmin.from("patrons").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? versPatron(data as PatronDB) : undefined;
}

export async function creerPatron(s: PatronSaisie): Promise<Patron> {
  const { data, error } = await supabaseAdmin.from("patrons").insert([versLigne(s)]).select().single();
  if (error) throw error;
  return versPatron(data as PatronDB);
}

export async function modifierPatron(id: string, s: PatronSaisie): Promise<Patron | undefined> {
  const { data, error } = await supabaseAdmin
    .from("patrons")
    .update({ ...versLigne(s), updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .maybeSingle();
  if (error) throw error;
  return data ? versPatron(data as PatronDB) : undefined;
}

export async function supprimerPatron(id: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from("patrons").delete().eq("id", id).select("id");
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}
