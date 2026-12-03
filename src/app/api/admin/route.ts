import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { verifierAdmin } from "@/lib/adminAuth";
import { getCommandes, getCommandeById, mettreAJourStatut } from "@/lib/commandes";
import { echapperHtml as e } from "@/lib/html";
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

function formatPrice(price: number): string {
  return new Intl.NumberFormat("fr-CA", {
    style: "currency",
    currency: "CAD",
  }).format(price);
}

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
          html: `
            <!DOCTYPE html>
            <html>
            <body style="font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.6; color: #1A1A1A; max-width: 600px; margin: 0 auto; padding: 20px;">
              <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #8B4557; margin: 0;">MToi Créations</h1>
              </div>

              <div style="background: #D1FAE5; border: 1px solid #10B981; border-radius: 12px; padding: 24px; text-align: center; margin-bottom: 24px;">
                <h2 style="color: #065F46; margin: 0;">Paiement reçu !</h2>
              </div>

              <p>Bonjour ${e(commande.client.prenom || commande.client.nom)},</p>

              <p>J'ai bien reçu votre paiement pour la commande <strong>${commande.numeroCommande}</strong>.</p>

              <p>Je vais maintenant préparer votre commande avec soin. Vous recevrez un email dès qu'elle sera expédiée.</p>

              <div style="background: #F5F0EB; border-radius: 12px; padding: 24px; margin: 24px 0;">
                <h3 style="margin-top: 0;">Récapitulatif</h3>
                <p><strong>Commande :</strong> ${commande.numeroCommande}</p>
                <p><strong>Total payé :</strong> ${formatPrice(commande.total)}</p>
                <p style="margin-bottom: 0;"><strong>Livraison à :</strong><br>
                  ${e(commande.client.adresse.ligne1)}<br>
                  ${e(commande.client.adresse.ville)}, ${e(commande.client.adresse.province)} ${e(commande.client.adresse.codePostal)}
                </p>
              </div>

              <p>Merci pour votre confiance !</p>

              <p style="color: #6B6B6B; margin-top: 32px;">
                <em>Créations artisanales faites avec soin et passion</em>
              </p>
            </body>
            </html>
          `,
        });
      }

      if (nouveauStatut === "annulee" && process.env.RESEND_API_KEY) {
        await resend.emails.send({
          from: process.env.EMAIL_FROM || "MToi Créations <commandes@mtoicreations.com>",
          to: commande.client.email,
          subject: `Commande annulée - ${commande.numeroCommande}`,
          html: `
            <!DOCTYPE html>
            <html>
            <body style="font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.6; color: #1A1A1A; max-width: 600px; margin: 0 auto; padding: 20px;">
              <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #8B4557; margin: 0;">MToi Créations</h1>
              </div>

              <p>Bonjour ${e(commande.client.prenom || commande.client.nom)},</p>

              <p>Votre commande <strong>${commande.numeroCommande}</strong> a été annulée.</p>

              <p>Si vous avez des questions, n'hésitez pas à me contacter.</p>

              <p>À bientôt !</p>

              <p style="color: #6B6B6B; margin-top: 32px;">
                <em>Créations artisanales faites avec soin et passion</em>
              </p>
            </body>
            </html>
          `,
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
