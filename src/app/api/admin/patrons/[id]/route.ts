import { NextRequest, NextResponse } from "next/server";
import { verifierAdmin } from "@/lib/adminAuth";
import { estUuid } from "@/lib/materiaux";
import { getPatronById, modifierPatron, supprimerPatron } from "@/lib/patrons";
import { validerPatron } from "@/lib/patronsCalculs";

// Atelier : lecture, modification et suppression d'un patron.

type Contexte = { params: { id: string } };

const introuvable = () => NextResponse.json({ error: "Patron introuvable" }, { status: 404 });

export async function GET(request: NextRequest, { params }: Contexte) {
  if (!verifierAdmin(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  if (!estUuid(params.id)) return introuvable();

  try {
    const patron = await getPatronById(params.id);
    return patron ? NextResponse.json(patron) : introuvable();
  } catch (error) {
    console.error("Erreur GET patron:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

// Remplacement complet : le formulaire renvoie toujours tout le patron.
export async function PATCH(request: NextRequest, { params }: Contexte) {
  if (!verifierAdmin(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  if (!estUuid(params.id)) return introuvable();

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
    const patron = await modifierPatron(params.id, resultat.saisie);
    return patron ? NextResponse.json(patron) : introuvable();
  } catch (error) {
    console.error("Erreur PATCH patron:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: Contexte) {
  if (!verifierAdmin(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  if (!estUuid(params.id)) return introuvable();

  try {
    return (await supprimerPatron(params.id)) ? NextResponse.json({ ok: true }) : introuvable();
  } catch (error) {
    console.error("Erreur DELETE patron:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
