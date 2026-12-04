import { NextRequest, NextResponse } from "next/server";
import { verifierAdmin } from "@/lib/adminAuth";
import { REGLAGES_PAR_DEFAUT, enregistrerReglagesAtelier, getReglagesAtelier } from "@/lib/atelierReglages";

// Atelier : réglages privés (taux horaire). Protégé, contrairement à /api/settings.

function tableAbsente(error: unknown): boolean {
  const code = (error as { code?: string })?.code;
  return code === "42P01" || code === "PGRST205";
}

export async function GET(request: NextRequest) {
  if (!verifierAdmin(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  try {
    return NextResponse.json(await getReglagesAtelier());
  } catch (error) {
    // Table pas encore créée : le calculateur fonctionne quand même, à 15 $/h.
    if (tableAbsente(error)) return NextResponse.json({ ...REGLAGES_PAR_DEFAUT, tableAbsente: true });
    console.error("Erreur GET reglages atelier:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  if (!verifierAdmin(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  let body: { tauxHoraireCents?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const taux = body.tauxHoraireCents;
  if (typeof taux !== "number" || !Number.isInteger(taux) || taux < 0 || taux > 100000) {
    return NextResponse.json({ error: "Le taux horaire est invalide." }, { status: 400 });
  }

  try {
    return NextResponse.json(await enregistrerReglagesAtelier({ tauxHoraireCents: taux }));
  } catch (error) {
    if (tableAbsente(error)) {
      return NextResponse.json(
        { error: "La table des réglages n'existe pas encore dans Supabase.", code: "TABLE_ABSENTE" },
        { status: 503 }
      );
    }
    console.error("Erreur PUT reglages atelier:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
