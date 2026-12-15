import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { getCommandeById, mettreAJourStatut } from "@/lib/commandes";
import { verifierAdmin } from "@/lib/adminAuth";
import { echapperHtml as e } from "@/lib/html";
import { bandeau, pageCourriel, paragraphe, titre } from "@/lib/gabaritCourriel";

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

      const bonjour = titre(`Bonjour ${e(commande.client.prenom || commande.client.nom)},`, 2);
      const numero = `<strong>${e(commande.numeroCommande)}</strong>`;

      if (statut === "payee") {
        emailSubject = `Paiement confirmé - Commande ${commande.numeroCommande}`;
        emailContent = [
          bonjour,
          bandeau("Paiement confirmé"),
          paragraphe(`J'ai bien reçu ton paiement pour la commande ${numero}.`),
          paragraphe("Je prépare maintenant ta commande avec soin. Tu recevras un courriel quand elle sera expédiée."),
        ].join("\n");
      } else if (statut === "en_production") {
        emailSubject = `Ta commande est en préparation - ${commande.numeroCommande}`;
        emailContent = [
          bonjour,
          bandeau("Ta commande est en fabrication"),
          paragraphe(`Bonne nouvelle : j'ai commencé la fabrication de ta commande ${numero}.`),
          paragraphe("Chaque pièce est faite à la main. Tu recevras un courriel dès qu'elle sera prête à partir."),
        ].join("\n");
      } else if (statut === "expediee") {
        emailSubject = `Ta commande est en route - ${commande.numeroCommande}`;
        const a = commande.client.adresse;
        emailContent = [
          bonjour,
          bandeau("Ta commande est en route"),
          paragraphe(`Ta commande ${numero} vient de partir.`),
          commande.transporteur ? paragraphe(`<strong>Transporteur :</strong> ${e(commande.transporteur)}`) : "",
          commande.numeroSuivi ? paragraphe(`<strong>Numéro de suivi :</strong> ${e(commande.numeroSuivi)}`) : "",
          paragraphe(
            `<strong>Adresse de livraison :</strong><br>${e(commande.client.nom)}<br>${e(a.ligne1)}<br>${a.ligne2 ? `${e(a.ligne2)}<br>` : ""}${e(a.ville)}, ${e(a.province)} ${e(a.codePostal)}`
          ),
        ].join("\n");
      } else if (statut === "livree") {
        emailSubject = `Commande livrée - ${commande.numeroCommande}`;
        emailContent = [
          bonjour,
          bandeau("Ta commande est livrée"),
          paragraphe(`Ta commande ${numero} a été livrée.`),
          paragraphe("J'espère que tes créations te plairont! N'hésite pas à me laisser un avis."),
          paragraphe("Merci d'avoir choisi MToi Créations."),
        ].join("\n");
      }

      if (emailSubject && emailContent) {
        const emailHtml = pageCourriel({ apercu: emailSubject, contenu: emailContent });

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
