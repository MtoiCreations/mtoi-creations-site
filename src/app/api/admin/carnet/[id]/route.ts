import { NextRequest, NextResponse } from "next/server";
import { verifierAdmin } from "@/lib/adminAuth";
import {
  changerPaiementAtelier,
  changerStatutAtelier,
  deduireInventaire,
  getCommandeAtelierById,
  modifierCommandeAtelier,
  restaurerInventaire,
  supprimerCommandeAtelier,
} from "@/lib/carnet";
import { STATUTS_ATELIER, StatutAtelier, calculerDeduction, validerCommandeAtelier } from "@/lib/carnetCalculs";
import { estUuid, getMateriaux } from "@/lib/materiaux";
import { getPatrons } from "@/lib/patrons";

// Atelier : une commande du carnet.
//   GET    lecture
//   PUT    modification du client, des articles, des dates et des notes
//   PATCH  gestes, combinables : { statut }, { deduire }, { restaurer }, { paiement }
//   DELETE suppression (le matériel déjà retiré n'est pas remis)

type Contexte = { params: { id: string } };

const introuvable = () => NextResponse.json({ error: "Commande introuvable" }, { status: 404 });
const nonAutorise = () => NextResponse.json({ error: "Non autorisé" }, { status: 401 });

async function lireCorps(request: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const b = await request.json();
    return b && typeof b === "object" ? b : null;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest, { params }: Contexte) {
  if (!verifierAdmin(request)) return nonAutorise();
  if (!estUuid(params.id)) return introuvable();

  try {
    const commande = await getCommandeAtelierById(params.id);
    return commande ? NextResponse.json(commande) : introuvable();
  } catch (error) {
    console.error("Erreur GET commande atelier:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, { params }: Contexte) {
  if (!verifierAdmin(request)) return nonAutorise();
  if (!estUuid(params.id)) return introuvable();

  const body = await lireCorps(request);
  if (!body) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });

  const resultat = validerCommandeAtelier(body);
  if (!resultat.ok) {
    return NextResponse.json({ error: resultat.erreurs.join(" "), erreurs: resultat.erreurs }, { status: 400 });
  }

  try {
    const commande = await modifierCommandeAtelier(params.id, resultat.saisie);
    return commande ? NextResponse.json(commande) : introuvable();
  } catch (error) {
    console.error("Erreur PUT commande atelier:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: Contexte) {
  if (!verifierAdmin(request)) return nonAutorise();
  if (!estUuid(params.id)) return introuvable();

  const body = await lireCorps(request);
  if (!body) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });

  const statut = body.statut as StatutAtelier | undefined;
  if (statut !== undefined && !STATUTS_ATELIER.some((s) => s.valeur === statut)) {
    return NextResponse.json({ error: "Statut invalide." }, { status: 400 });
  }

  const paiement = body.paiement as { payee?: unknown; payeeLe?: unknown; modePaiement?: unknown } | undefined;
  if (paiement !== undefined) {
    const dateOk = paiement.payeeLe === undefined || (typeof paiement.payeeLe === "string" && /^\d{4}-\d{2}-\d{2}$/.test(paiement.payeeLe));
    const modeOk = paiement.modePaiement === undefined || (typeof paiement.modePaiement === "string" && paiement.modePaiement.length <= 40);
    if (typeof paiement.payee !== "boolean" || !dateOk || !modeOk) {
      return NextResponse.json({ error: "Paiement invalide." }, { status: 400 });
    }
  }

  try {
    const commande = await getCommandeAtelierById(params.id);
    if (!commande) return introuvable();

    if (paiement !== undefined) {
      await changerPaiementAtelier(params.id, {
        payee: paiement.payee as boolean,
        payeeLe: paiement.payeeLe as string | undefined,
        modePaiement: (paiement.modePaiement as string | undefined)?.trim() || undefined,
      });
    }

    // Retrait du matériel : recalculé ici, à partir des patrons et de l'inventaire
    // actuels (l'aperçu de la page n'est qu'indicatif). La fonction SQL refuse un
    // second retrait, même lancé au même moment depuis un autre appareil.
    if (body.deduire === true && !commande.inventaireDeduit && commande.statut !== "annulee" && statut !== "annulee") {
      const [patrons, materiaux] = await Promise.all([getPatrons(), getMateriaux()]);
      const lignes = calculerDeduction(commande.articles, patrons, materiaux);
      const fait = await deduireInventaire(params.id, lignes);
      if (!fait) {
        return NextResponse.json(
          { error: "L'inventaire de cette commande a déjà été retiré.", code: "DEJA_DEDUIT" },
          { status: 409 }
        );
      }
    }

    // Remise en inventaire (commande annulée avant la coupe, ou retrait par erreur).
    if (body.restaurer === true && commande.inventaireDeduit) {
      await restaurerInventaire(params.id);
    }

    if (statut !== undefined) {
      await changerStatutAtelier(params.id, statut);
    }

    return NextResponse.json(await getCommandeAtelierById(params.id));
  } catch (error) {
    console.error("Erreur PATCH commande atelier:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: Contexte) {
  if (!verifierAdmin(request)) return nonAutorise();
  if (!estUuid(params.id)) return introuvable();

  try {
    return (await supprimerCommandeAtelier(params.id)) ? NextResponse.json({ ok: true }) : introuvable();
  } catch (error) {
    console.error("Erreur DELETE commande atelier:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
