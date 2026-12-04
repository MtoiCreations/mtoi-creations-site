import { NextRequest, NextResponse } from "next/server";
import { verifierAdmin } from "@/lib/adminAuth";
import { creerMateriau, getMateriaux } from "@/lib/materiaux";
import { validerMateriau } from "@/lib/materiauxCalculs";

// Atelier : liste et création du matériel (tissus et fournitures).

export async function GET(request: NextRequest) {
  if (!verifierAdmin(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  try {
    return NextResponse.json(await getMateriaux());
  } catch (error) {
    console.error("Erreur GET materiaux:", error);
    // Table absente : le script supabase/atelier-01-materiaux.sql n'a pas été exécuté.
    const code = (error as { code?: string })?.code;
    if (code === "42P01" || code === "PGRST205") {
      return NextResponse.json(
        { error: "La table du matériel n'existe pas encore dans Supabase.", code: "TABLE_ABSENTE" },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!verifierAdmin(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const resultat = validerMateriau(body);
  if (!resultat.ok) {
    return NextResponse.json({ error: resultat.erreurs.join(" "), erreurs: resultat.erreurs }, { status: 400 });
  }

  try {
    return NextResponse.json(await creerMateriau(resultat.saisie), { status: 201 });
  } catch (error) {
    console.error("Erreur POST materiaux:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
