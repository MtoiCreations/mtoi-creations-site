import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { getCommandeById, mettreAJourStatut } from "@/lib/commandes";
import { verifierAdmin } from "@/lib/adminAuth";
import { echapperHtml as e } from "@/lib/html";

const resend = new Resend(process.env.RESEND_API_KEY);

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifierAdmin(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  try {
    const { id } = await params;
    const commande = await getCommandeById(id);

    if (!commande) {
      return NextResponse.json({ error: "Commande non trouvée" }, { status: 404 });
    }

    return NextResponse.json(commande);
  } catch (error) {
    console.error("Erreur récupération commande:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifierAdmin(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const { statut, numeroSuivi, transporteur, envoyerEmail, forcerPaiement } = body;

    const existante = await getCommandeById(id);

    if (!existante) {
      return NextResponse.json({ error: "Commande non trouvée" }, { status: 404 });
    }

    const ancienStatut = existante.statut;

    // Une commande par carte passe à « payée » quand Stripe confirme le paiement.
    // La marquer payée à la main n'est permis qu'avec une confirmation explicite
    // (par exemple si le paiement est visible dans Stripe mais que l'avis n'est pas arrivé).
    if (
      statut === "payee" &&
      ancienStatut === "en_attente" &&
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

    const commande = await mettreAJourStatut(id, statut || existante.statut, {
      numeroSuivi,
      transporteur,
    });

    if (envoyerEmail && process.env.RESEND_API_KEY && statut !== ancienStatut) {
      let emailSubject = "";
      let emailContent = "";

      if (statut === "payee") {
        emailSubject = `Paiement confirmé - Commande ${commande.numeroCommande}`;
        emailContent = `
          <h2>Paiement confirmé !</h2>
          <p>Bonjour ${e(commande.client.prenom || commande.client.nom)},</p>
          <p>Nous avons bien reçu votre paiement pour la commande <strong>${commande.numeroCommande}</strong>.</p>
          <p>Nous allons maintenant préparer votre commande avec soin. Vous recevrez un email lorsqu'elle sera expédiée.</p>
        `;
      } else if (statut === "en_production") {
        emailSubject = `Votre commande est en préparation - ${commande.numeroCommande}`;
        emailContent = `
          <h2>Votre commande est en cours de fabrication</h2>
          <p>Bonjour ${e(commande.client.prenom || commande.client.nom)},</p>
          <p>Bonne nouvelle ! Nous avons commencé la fabrication de votre commande <strong>${commande.numeroCommande}</strong>.</p>
          <p>Chaque pièce est faite à la main avec amour. Vous recevrez un email dès qu'elle sera prête à être expédiée.</p>
        `;
      } else if (statut === "expediee") {
        emailSubject = `Votre commande est en route ! - ${commande.numeroCommande}`;
        emailContent = `
          <h2>Votre commande a été expédiée !</h2>
          <p>Bonjour ${e(commande.client.prenom || commande.client.nom)},</p>
          <p>Excellente nouvelle ! Votre commande <strong>${commande.numeroCommande}</strong> est maintenant en route vers vous.</p>
          ${commande.transporteur ? `<p><strong>Transporteur :</strong> ${e(commande.transporteur)}</p>` : ""}
          ${commande.numeroSuivi ? `<p><strong>Numéro de suivi :</strong> ${e(commande.numeroSuivi)}</p>` : ""}
          <p><strong>Adresse de livraison :</strong><br>
          ${e(commande.client.nom)}<br>
          ${e(commande.client.adresse.ligne1)}<br>
          ${commande.client.adresse.ligne2 ? `${e(commande.client.adresse.ligne2)}<br>` : ""}
          ${e(commande.client.adresse.ville)}, ${e(commande.client.adresse.province)} ${e(commande.client.adresse.codePostal)}</p>
        `;
      } else if (statut === "livree") {
        emailSubject = `Commande livrée - ${commande.numeroCommande}`;
        emailContent = `
          <h2>Votre commande a été livrée !</h2>
          <p>Bonjour ${e(commande.client.prenom || commande.client.nom)},</p>
          <p>Votre commande <strong>${commande.numeroCommande}</strong> a été livrée.</p>
          <p>Nous espérons que vos créations vous plairont ! N'hésitez pas à nous laisser un avis.</p>
          <p>Merci d'avoir choisi MToi Créations.</p>
        `;
      }

      if (emailSubject && emailContent) {
        const emailHtml = `
          <!DOCTYPE html>
          <html>
          <head><meta charset="utf-8"></head>
          <body style="font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.6; color: #1A1A1A; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="text-align: center; margin-bottom: 30px;">
              <h1 style="color: #8B4557; margin: 0; font-size: 28px;">MToi Créations</h1>
            </div>
            <div style="background: #FFF; border: 1px solid #E8E0D8; border-radius: 12px; padding: 24px; margin-bottom: 24px;">
              ${emailContent}
            </div>
            <div style="text-align: center; color: #6B6B6B; font-size: 14px; margin-top: 32px;">
              <p>Des questions ? Répondez directement à cet email.</p>
              <p><strong>MToi Créations</strong><br>Créations artisanales faites avec soin et passion</p>
            </div>
          </body>
          </html>
        `;

        await resend.emails.send({
          from: process.env.EMAIL_FROM || "MToi Créations <commandes@mtoicreations.com>",
          to: commande.client.email,
          subject: emailSubject,
          html: emailHtml,
        });
      }
    }

    return NextResponse.json({
      success: true,
      commande,
      message: envoyerEmail ? "Statut mis à jour et email envoyé" : "Statut mis à jour"
    });
  } catch (error) {
    console.error("Erreur mise à jour commande:", error);
    return NextResponse.json(
      { error: "Erreur lors de la mise à jour" },
      { status: 500 }
    );
  }
}
