import { Resend } from "resend";
import { Commande } from "@/types";
import { echapperHtml as e } from "@/lib/html";
import {
  COULEURS,
  bloc,
  bandeau,
  bouton,
  cellule,
  celluleEntete,
  formatPrix as formatPrice,
  lignesMontants,
  pageCourriel,
  paragraphe,
  titre,
} from "@/lib/gabaritCourriel";

// Courriels envoyés quand une commande est payée : confirmation à la cliente et
// avis à la propriétaire. Construits à partir de la commande enregistrée (prix
// facturés), et non du panier. Mise en page commune : src/lib/gabaritCourriel.ts.

function lignesArticles(commande: Commande): string {
  return commande.articles
    .map((item) => {
      const details: string[] = [];
      if (item.varianteSelectionnee?.nom) details.push(e(item.varianteSelectionnee.nom));
      if (item.couleurSelectionnee) details.push(`Couleur : ${e(item.couleurSelectionnee)}`);
      if (item.tailleSelectionnee) details.push(`Taille : ${e(item.tailleSelectionnee)}`);
      for (const a of item.accessoiresSelectionnes || []) {
        details.push(`${e(a.accessoire.nom)} : ${e(a.variante.nom)}`);
      }
      const nom = `${e(item.produit.nom)}${details.map((d) => `<br><span style="font-size: 14px; color: ${COULEURS.encreDouce};">${d}</span>`).join("")}`;
      return `<tr>${cellule(nom)}${cellule(String(item.quantite), "center")}${cellule(formatPrice(item.produit.prix * item.quantite), "right")}</tr>`;
    })
    .join("");
}

function courrielCliente(commande: Commande): string {
  const c = commande.client;
  const date = new Date(commande.dateCreation).toLocaleDateString("fr-CA", { dateStyle: "long" });
  const contenu = [
    titre(`Merci pour ta commande, ${e(c.prenom || c.nom)}`, 2),
    bandeau("Paiement confirmé"),
    paragraphe(`Commande <strong>${e(commande.numeroCommande)}</strong>, passée le ${date}.`, true),
    bloc(
      titre("Récapitulatif") +
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse;">
  <thead><tr>${celluleEntete("Produit")}${celluleEntete("Qté", "center")}${celluleEntete("Prix", "right")}</tr></thead>
  <tbody>${lignesArticles(commande)}</tbody>
</table>` +
        `<div style="height: 16px;"></div>` +
        lignesMontants([
          { libelle: "Sous-total", valeur: formatPrice(commande.sousTotal) },
          { libelle: "Livraison", valeur: commande.fraisLivraison === 0 ? "Gratuite" : formatPrice(commande.fraisLivraison) },
          { libelle: "Total", valeur: formatPrice(commande.total), fort: true },
        ])
    ),
    bloc(
      titre("Adresse de livraison") +
        `<p style="margin: 0;">${e(c.prenom)} ${e(c.nom)}<br>
${e(c.adresse.ligne1)}<br>
${c.adresse.ligne2 ? `${e(c.adresse.ligne2)}<br>` : ""}${e(c.adresse.ville)}, ${e(c.adresse.province)} ${e(c.adresse.codePostal)}</p>`
    ),
    bloc(
      titre("Prochaines étapes") +
        `<ol style="margin: 0; padding-left: 20px;">
  <li style="margin-bottom: 8px;">Je prépare ta commande avec soin.</li>
  <li style="margin-bottom: 8px;">Tu reçois un courriel quand elle est expédiée.</li>
  <li>Le numéro de suivi t'est envoyé par courriel.</li>
</ol>`
    ),
    commande.note ? bloc(titre("Ta note") + `<p style="margin: 0;">${e(commande.note)}</p>`) : "",
  ].join("\n");
  return pageCourriel({ apercu: `Paiement confirmé pour la commande ${e(commande.numeroCommande)}.`, contenu });
}

function urlAdmin(): string {
  return `${process.env.NEXT_PUBLIC_SITE_URL || "https://mtoicreations.com"}/admin/commandes`;
}

function courrielProprietaire(commande: Commande): string {
  const c = commande.client;
  const contenu = [
    titre("Nouvelle commande payée par carte", 2),
    bloc(
      lignesMontants([
        { libelle: "Numéro", valeur: e(commande.numeroCommande) },
        { libelle: "Cliente", valeur: `${e(c.prenom)} ${e(c.nom)}` },
        { libelle: "Courriel", valeur: e(c.email) },
        { libelle: "Total", valeur: formatPrice(commande.total), fort: true },
      ])
    ),
    bouton(urlAdmin(), "Voir les commandes"),
  ].join("\n");
  return pageCourriel({ apercu: `${e(commande.numeroCommande)} : ${formatPrice(commande.total)}`, contenu, signature: false });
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
    html: pageCourriel({
      apercu: `Paiement reçu pour une commande annulée : ${e(commande.numeroCommande)}`,
      signature: false,
      contenu: [
        titre("À vérifier : paiement reçu pour une commande annulée", 2),
        paragraphe("Stripe a confirmé un paiement pour une commande qui était déjà <strong>annulée</strong> sur le site."),
        bloc(
          lignesMontants([
            { libelle: "Numéro", valeur: e(commande.numeroCommande) },
            { libelle: "Cliente", valeur: `${e(c.prenom)} ${e(c.nom)}` },
            { libelle: "Courriel", valeur: e(c.email) },
            { libelle: "Montant payé", valeur: montant, fort: true },
          ])
        ),
        paragraphe(
          "La cliente n'a reçu aucune confirmation et le stock n'a pas été modifié. Choisis : remettre la commande en « Payée » dans l'admin (puis ajuster le stock et écrire à la cliente), ou rembourser le paiement dans Stripe."
        ),
        bouton(urlAdmin(), "Voir les commandes"),
      ].join("\n"),
    }),
  });
}
