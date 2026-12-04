import { supabaseAdmin } from "@/lib/supabase";

// Réglages privés de l'atelier (supabase/atelier-03-reglages.sql), côté serveur.
// Jamais dans la table « settings », dont la lecture est publique.

export interface ReglagesAtelier {
  tauxHoraireCents: number;
}

export const REGLAGES_PAR_DEFAUT: ReglagesAtelier = { tauxHoraireCents: 1500 };

export async function getReglagesAtelier(): Promise<ReglagesAtelier> {
  const { data, error } = await supabaseAdmin
    .from("atelier_reglages")
    .select("taux_horaire_cents")
    .eq("id", "global")
    .maybeSingle();
  if (error) throw error;
  return data ? { tauxHoraireCents: data.taux_horaire_cents } : REGLAGES_PAR_DEFAUT;
}

export async function enregistrerReglagesAtelier(r: ReglagesAtelier): Promise<ReglagesAtelier> {
  const { error } = await supabaseAdmin.from("atelier_reglages").upsert({
    id: "global",
    taux_horaire_cents: r.tauxHoraireCents,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
  return r;
}
