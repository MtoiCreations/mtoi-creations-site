import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { verifierAdmin } from "@/lib/adminAuth";
import { getCommandes, getCommandeById, mettreAJourStatut } from "@/lib/commandes";
import { echapperHtml as e } from "@/lib/html";
import { bandeau, bloc, formatPrix, lignesMontants, pageCourriel, paragraphe, titre } from "@/lib/gabaritCourriel";
import { StatutCommande } from "@/types";

const resend = new Resend(process.env.RESEND_API_KEY);

const STATUTS: StatutCommande[] = [
  "en_attente",
  "payee",
  "en_production",
  "prete",
  "expediee",
  "livree",
  "annulee",
];

export async function POST(request: NextRequest) {
  try {
    if (!verifierAdmin(request)) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const body = await request.json();
    const { action } = body;

    if (action === "login") {
      return NextResponse.json({ success: true });
    }

    if (action === "getCommandes") {
      const commandes = await getCommandes();
      return NextResponse.json(commandes);
    }

    if (action === "updateStatut") {
      const { commandeId, nouveauStatut, forcerPaiement } = body;

      if (typeof commandeId !== "string" || !STATUTS.includes(nouveauStatut)) {
        return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
      }

      const existante = await getCommandeById(commandeId);
      if (!existante) {
        return NextResponse.json({ error: "Commande non trouvée" }, { status: 404 });
      }

      // Même règle que PATCH /api/commandes/[id] : une commande par carte passe à
      // « payée » quand Stripe confirme le paiement, sauf confirmation explicite.
      if (
        nouveauStatut === "payee" &&
        existante.statut === "en_attente" &&
        existante.paiementStripe &&
        forcerPaiement !== true
      ) {
        return NextResponse.json(
          {
            code: "PAIEMENT_NON_CONFIRME",
            error: "Le paiement par carte n'est pas confirmé par Stripe. Vérifie-le dans Stripe avant de marquer la commande payée.",
          },
          { status: 409 }
        );
      }

      const commande = await mettreAJourStatut(commandeId, nouveauStatut);

      if (nouveauStatut === "payee" && process.env.RESEND_API_KEY) {
        await resend.emails.send({
          from: process.env.EMAIL_FROM || "MToi Créations <commandes@mtoicreations.com>",
          to: commande.client.email,
          subject: `Paiement reçu - Commande ${commande.numeroCommande}`,
          html: pageCourriel({
            apercu: `Paiement reçu pour la commande ${e(commande.numeroCommande)}.`,
            contenu: [
              titre(`Bonjour ${e(commande.client.prenom || commande.client.nom)},`, 2),
              bandeau("Paiement reçu"),
              paragraphe(`J'ai bien reçu ton paiement pour la commande <strong>${e(commande.numeroCommande)}</strong>.`),
              paragraphe("Je prépare maintenant ta commande avec soin. Tu recevras un courriel dès qu'elle sera expédiée."),
              bloc(
                titre("Récapitulatif") +
                  lignesMontants([
                    { libelle: "Commande", valeur: e(commande.numeroCommande) },
                    { libelle: "Total payé", valeur: formatPrix(commande.total), fort: true },
                  ]) +
                  `<p style="margin: 16px 0 0;"><strong>Livraison à :</strong><br>${e(commande.client.adresse.ligne1)}<br>${e(commande.client.adresse.ville)}, ${e(commande.client.adresse.province)} ${e(commande.client.adresse.codePostal)}</p>`
              ),
              paragraphe("Merci pour ta confiance!"),
            ].join("\n"),
          }),
        });
      }

      if (nouveauStatut === "annulee" && process.env.RESEND_API_KEY) {
        await resend.emails.send({
          from: process.env.EMAIL_FROM || "MToi Créations <commandes@mtoicreations.com>",
          to: commande.client.email,
          subject: `Commande annulée - ${commande.numeroCommande}`,
          html: pageCourriel({
            apercu: `Ta commande ${e(commande.numeroCommande)} a été annulée.`,
            contenu: [
              titre(`Bonjour ${e(commande.client.prenom || commande.client.nom)},`, 2),
              paragraphe(`Ta commande <strong>${e(commande.numeroCommande)}</strong> a été annulée.`),
              paragraphe("Si tu as des questions, réponds simplement à ce courriel."),
              paragraphe("À bientôt!"),
            ].join("\n"),
          }),
        });
      }

      return NextResponse.json({ success: true, commande });
    }

    return NextResponse.json({ error: "Action non reconnue" }, { status: 400 });
  } catch (error) {
    console.error("Erreur admin:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
