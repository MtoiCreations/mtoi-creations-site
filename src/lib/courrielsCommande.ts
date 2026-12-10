import { Resend } from "resend";
import { Commande } from "@/types";
import { echapperHtml as e } from "@/lib/html";

// Courriels envoyés quand une commande est payée : confirmation à la cliente et
// avis à la propriétaire. Construits à partir de la commande enregistrée (prix
// facturés), et non du panier. Même contenu que l'ancien envoi de /api/checkout ;
// la refonte visuelle des gabarits est la Session G.

function formatPrice(price: number): string {
  return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" }).format(price);
}

function lignesArticles(commande: Commande): string {
  return commande.articles
    .map((item) => {
      const details: string[] = [];
      if (item.varianteSelectionnee?.nom) details.push(e(item.varianteSelectionnee.nom));
      if (item.couleurSelectionnee) details.push(`Couleur: ${e(item.couleurSelectionnee)}`);
      if (item.tailleSelectionnee) details.push(`Taille: ${e(item.tailleSelectionnee)}`);
      for (const a of item.accessoiresSelectionnes || []) {
        details.push(`${e(a.accessoire.nom)}: ${e(a.variante.nom)}`);
      }
      return `<tr>
            <td style="padding: 12px; border-bottom: 1px solid #E8E0D8;">
              ${e(item.produit.nom)}
              ${details.map((d) => `<br><small style="color: #6B6B6B;">${d}</small>`).join("")}
            </td>
            <td style="padding: 12px; border-bottom: 1px solid #E8E0D8; text-align: center;">${item.quantite}</td>
            <td style="padding: 12px; border-bottom: 1px solid #E8E0D8; text-align: right;">${formatPrice(item.produit.prix * item.quantite)}</td>
          </tr>`;
    })
    .join("");
}

function courrielCliente(commande: Commande): string {
  const c = commande.client;
  return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.6; color: #1A1A1A; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="text-align: center; margin-bottom: 30px;">
          <h1 style="color: #8B4557; margin: 0; font-size: 28px;">MToi Créations</h1>
          <p style="color: #6B6B6B; margin-top: 5px;">Merci pour votre commande !</p>
        </div>

        <div style="background: #D4EDDA; border: 1px solid #28A745; border-radius: 12px; padding: 16px; margin-bottom: 24px; text-align: center;">
          <p style="margin: 0; color: #155724; font-weight: bold;">Paiement confirmé !</p>
        </div>

        <div style="background: #F5F0EB; border-radius: 12px; padding: 24px; margin-bottom: 24px;">
          <h2 style="margin-top: 0; color: #1A1A1A;">Commande ${e(commande.numeroCommande)}</h2>
          <p style="margin-bottom: 0; color: #6B6B6B;">
            Date : ${new Date(commande.dateCreation).toLocaleDateString("fr-CA", { dateStyle: "long" })}
          </p>
        </div>

        <div style="background: #FFF; border: 1px solid #E8E0D8; border-radius: 12px; padding: 24px; margin-bottom: 24px;">
          <h3 style="margin-top: 0; color: #1A1A1A;">Récapitulatif de votre commande</h3>
          <table style="width: 100%; border-collapse: collapse;">
            <thead>
              <tr style="background: #F5F0EB;">
                <th style="padding: 12px; text-align: left;">Produit</th>
                <th style="padding: 12px; text-align: center;">Qté</th>
                <th style="padding: 12px; text-align: right;">Prix</th>
              </tr>
            </thead>
            <tbody>
              ${lignesArticles(commande)}
            </tbody>
          </table>

          <div style="margin-top: 16px; padding-top: 16px; border-top: 2px solid #E8E0D8;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
              <span>Sous-total</span>
              <span>${formatPrice(commande.sousTotal)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
              <span>Livraison</span>
              <span>${commande.fraisLivraison === 0 ? "Gratuite" : formatPrice(commande.fraisLivraison)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 18px; font-weight: bold; color: #8B4557;">
              <span>Total</span>
              <span>${formatPrice(commande.total)}</span>
            </div>
          </div>
        </div>

        <div style="background: #FFF; border: 1px solid #E8E0D8; border-radius: 12px; padding: 24px; margin-bottom: 24px;">
          <h3 style="margin-top: 0; color: #1A1A1A;">Adresse de livraison</h3>
          <p style="margin: 0;">
            ${e(c.prenom)} ${e(c.nom)}<br>
            ${e(c.adresse.ligne1)}<br>
            ${c.adresse.ligne2 ? `${e(c.adresse.ligne2)}<br>` : ""}
            ${e(c.adresse.ville)}, ${e(c.adresse.province)} ${e(c.adresse.codePostal)}
          </p>
        </div>

        <div style="background: #FFF; border: 1px solid #E8E0D8; border-radius: 12px; padding: 24px; margin-bottom: 24px;">
          <h3 style="margin-top: 0; color: #1A1A1A;">Prochaines étapes</h3>
          <ol style="margin: 0; padding-left: 20px; color: #6B6B6B;">
            <li style="margin-bottom: 8px;">Nous allons préparer votre commande avec soin</li>
            <li style="margin-bottom: 8px;">Vous recevrez un email lorsqu'elle sera expédiée</li>
            <li>Le numéro de suivi vous sera communiqué par email</li>
          </ol>
        </div>

        ${commande.note ? `
        <div style="background: #FFF; border: 1px solid #E8E0D8; border-radius: 12px; padding: 24px; margin-bottom: 24px;">
          <h3 style="margin-top: 0; color: #1A1A1A;">Note</h3>
          <p style="margin: 0; color: #6B6B6B;">${e(commande.note)}</p>
        </div>
        ` : ""}

        <div style="text-align: center; color: #6B6B6B; font-size: 14px; margin-top: 32px;">
          <p>Des questions ? Répondez directement à cet email.</p>
          <p style="margin-top: 16px;">
            <strong>MToi Créations</strong><br>
            Créations artisanales faites avec soin et passion
          </p>
        </div>
      </body>
      </html>
    `;
}

function courrielProprietaire(commande: Commande): string {
  const c = commande.client;
  return `<p>Nouvelle commande payée par carte !</p>
               <p>Numéro : ${e(commande.numeroCommande)}</p>
               <p>Client : ${e(c.prenom)} ${e(c.nom)} (${e(c.email)})</p>
               <p>Total : ${formatPrice(commande.total)}</p>
               <p><a href="${process.env.NEXT_PUBLIC_SITE_URL}/admin/commandes">Voir les commandes</a></p>`;
}

export async function envoyerCourrielsCommandePayee(commande: Commande): Promise<void> {
  if (!process.env.RESEND_API_KEY) return;
  const resend = new Resend(process.env.RESEND_API_KEY);
  const from = process.env.EMAIL_FROM || "MToi Créations <commandes@mtoicreations.com>";

  await resend.emails.send({
    from,
    to: commande.client.email,
    subject: `Confirmation de commande ${commande.numeroCommande}`,
    html: courrielCliente(commande),
  });

  await resend.emails.send({
    from,
    to: process.env.ORDERS_NOTIFICATION_EMAIL || "mtoicreations@hotmail.com",
    subject: `Nouvelle commande payée ${commande.numeroCommande}`,
    html: courrielProprietaire(commande),
  });
}

// Paiement reçu pour une commande déjà annulée : cas rare (paiement terminé juste
// avant l'expiration, ou événement Stripe arrivé très en retard). Avis à la
// propriétaire seulement ; aucun courriel à la cliente, aucune baisse de stock.
export async function avertirPaiementSurCommandeAnnulee(
  commande: Commande,
  montantCents: number | null
): Promise<void> {
  if (!process.env.RESEND_API_KEY) return;
  const resend = new Resend(process.env.RESEND_API_KEY);
  const c = commande.client;
  const montant = montantCents === null ? "inconnu" : formatPrice(montantCents / 100);

  await resend.emails.send({
    from: process.env.EMAIL_FROM || "MToi Créations <commandes@mtoicreations.com>",
    to: process.env.ORDERS_NOTIFICATION_EMAIL || "mtoicreations@hotmail.com",
    subject: `À vérifier : paiement reçu pour la commande annulée ${commande.numeroCommande}`,
    html: `<p>Stripe a confirmé un paiement pour une commande qui était déjà <strong>annulée</strong> sur le site.</p>
           <p>Numéro : ${e(commande.numeroCommande)}</p>
           <p>Client : ${e(c.prenom)} ${e(c.nom)} (${e(c.email)})</p>
           <p>Montant payé : ${montant}</p>
           <p>La cliente n'a reçu aucune confirmation et le stock n'a pas été modifié. Choisis : remettre la commande en « Payée » dans l'admin (puis ajuster le stock et écrire à la cliente), ou rembourser le paiement dans Stripe.</p>
           <p><a href="${process.env.NEXT_PUBLIC_SITE_URL}/admin/commandes">Voir les commandes</a></p>`,
  });
}
