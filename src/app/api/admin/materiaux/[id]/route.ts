import { NextRequest, NextResponse } from "next/server";
import { verifierAdmin } from "@/lib/adminAuth";
import { estUuid, getMateriauById, modifierMateriau, supprimerMateriau } from "@/lib/materiaux";
import { validerMateriau } from "@/lib/materiauxCalculs";

// Atelier : lecture, modification et suppression d'un matériau.

type Contexte = { params: { id: string } };

const introuvable = () => NextResponse.json({ error: "Matériau introuvable" }, { status: 404 });

export async function GET(request: NextRequest, { params }: Contexte) {
  if (!verifierAdmin(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  if (!estUuid(params.id)) return introuvable();

  try {
    const materiau = await getMateriauById(params.id);
    return materiau ? NextResponse.json(materiau) : introuvable();
  } catch (error) {
    console.error("Erreur GET materiau:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

// Remplacement complet : le formulaire renvoie toujours tous les champs.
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

  const resultat = validerMateriau(body);
  if (!resultat.ok) {
    return NextResponse.json({ error: resultat.erreurs.join(" "), erreurs: resultat.erreurs }, { status: 400 });
  }

  try {
    const materiau = await modifierMateriau(params.id, resultat.saisie);
    return materiau ? NextResponse.json(materiau) : introuvable();
  } catch (error) {
    console.error("Erreur PATCH materiau:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: Contexte) {
  if (!verifierAdmin(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  if (!estUuid(params.id)) return introuvable();

  try {
    return (await supprimerMateriau(params.id)) ? NextResponse.json({ ok: true }) : introuvable();
  } catch (error) {
    console.error("Erreur DELETE materiau:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
