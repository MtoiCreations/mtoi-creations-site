import { NextRequest, NextResponse } from "next/server";
import { verifierAdmin } from "@/lib/adminAuth";
import { creerCommandeAtelier, getCommandesAtelier } from "@/lib/carnet";
import { validerCommandeAtelier } from "@/lib/carnetCalculs";

// Atelier : carnet de commandes (prises hors du site), liste et création.

export async function GET(request: NextRequest) {
  if (!verifierAdmin(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  try {
    return NextResponse.json(await getCommandesAtelier());
  } catch (error) {
    console.error("Erreur GET carnet:", error);
    const code = (error as { code?: string })?.code;
    if (code === "42P01" || code === "PGRST205") {
      return NextResponse.json(
        { error: "La table du carnet de commandes n'existe pas encore dans Supabase.", code: "TABLE_ABSENTE" },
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

  const resultat = validerCommandeAtelier(body);
  if (!resultat.ok) {
    return NextResponse.json({ error: resultat.erreurs.join(" "), erreurs: resultat.erreurs }, { status: 400 });
  }

  try {
    return NextResponse.json(await creerCommandeAtelier(resultat.saisie), { status: 201 });
  } catch (error) {
    console.error("Erreur POST carnet:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
