import { NextRequest, NextResponse } from "next/server";
import { verifierAdmin } from "@/lib/adminAuth";
import { creerPatron, getPatrons } from "@/lib/patrons";
import { validerPatron } from "@/lib/patronsCalculs";

// Atelier : liste et création des patrons.

export async function GET(request: NextRequest) {
  if (!verifierAdmin(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  try {
    return NextResponse.json(await getPatrons());
  } catch (error) {
    console.error("Erreur GET patrons:", error);
    // Table absente : le script supabase/atelier-02-patrons.sql n'a pas été exécuté.
    const code = (error as { code?: string })?.code;
    if (code === "42P01" || code === "PGRST205") {
      return NextResponse.json(
        { error: "La table des patrons n'existe pas encore dans Supabase.", code: "TABLE_ABSENTE" },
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

  const resultat = validerPatron(body);
  if (!resultat.ok) {
    return NextResponse.json({ error: resultat.erreurs.join(" "), erreurs: resultat.erreurs }, { status: 400 });
  }

  try {
    return NextResponse.json(await creerPatron(resultat.saisie), { status: 201 });
  } catch (error) {
    console.error("Erreur POST patrons:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
