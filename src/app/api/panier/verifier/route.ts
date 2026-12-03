import { NextRequest, NextResponse } from "next/server";
import { lireProduitsPourCommande, CatalogueIndisponibleError } from "@/lib/catalogue";

// Route publique : renvoie le prix et le stock actuels des produits d'un panier,
// pour que la page panier corrige un panier conservé depuis longtemps.
// Lit le catalogue Supabase sans repli sur produits.json : si le catalogue est
// indisponible, la page ne corrige rien (503) et /api/checkout reste l'arbitre.
const ID_VALIDE = /^[A-Za-z0-9_.-]{1,100}$/;

export async function POST(request: NextRequest) {
  let ids: unknown;
  try {
    ids = (await request.json())?.ids;
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > 50 ||
    !ids.every((id) => typeof id === "string" && ID_VALIDE.test(id))
  ) {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  try {
    const catalogue = await lireProduitsPourCommande(Array.from(new Set(ids as string[])));
    const produits = Array.from(catalogue.values())
      .filter((p) => p.prixCents > 0)
      .map((p) => ({
        id: p.id,
        prix: p.prixCents / 100,
        quantiteDisponible: p.quantiteDisponible,
        surCommande: p.surCommande,
      }));
    return NextResponse.json({ produits });
  } catch (error) {
    if (error instanceof CatalogueIndisponibleError) {
      console.error("Catalogue indisponible (panier):", error);
      return NextResponse.json({ error: "Catalogue indisponible" }, { status: 503 });
    }
    console.error("Erreur vérification panier:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
