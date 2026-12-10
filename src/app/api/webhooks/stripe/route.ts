import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { annulerCommande, decrementerStock, getCommandeById, passerDeStatut } from "@/lib/commandes";
import { avertirPaiementSurCommandeAnnulee, envoyerCourrielsCommandePayee } from "@/lib/courrielsCommande";

// Webhook Stripe (voir PLAN-WEBHOOK-STRIPE.md).
// Route publique, mais seuls les messages signés par Stripe sont acceptés
// (STRIPE_WEBHOOK_SECRET). Événements traités :
// - checkout.session.completed : en_attente → payee, baisse du stock, courriels ;
// - checkout.session.expired   : en_attente → annulee ;
// - charge.refunded            : remboursement complet → annulee (le stock n'est
//   pas remis : l'article peut être déjà expédié ; la propriétaire l'ajuste).
// Chaque passage de statut n'a lieu que si la commande est encore en_attente :
// un événement reçu deux fois ne fait rien la deuxième fois.

export async function POST(request: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    console.error("Webhook Stripe : STRIPE_WEBHOOK_SECRET absent.");
    return NextResponse.json({ error: "Webhook non configuré" }, { status: 500 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Signature absente" }, { status: 400 });
  }

  // La signature porte sur le corps brut : il faut le lire tel quel.
  const corps = await request.text();

  let evenement: Stripe.Event;
  try {
    evenement = stripe.webhooks.constructEvent(corps, signature, secret);
  } catch (error) {
    console.error("Webhook Stripe : signature invalide.", error);
    return NextResponse.json({ error: "Signature invalide" }, { status: 400 });
  }

  try {
    if (evenement.type === "checkout.session.completed") {
      await paiementRecu(evenement.data.object as Stripe.Checkout.Session);
    } else if (evenement.type === "checkout.session.expired") {
      await sessionExpiree(evenement.data.object as Stripe.Checkout.Session);
    } else if (evenement.type === "charge.refunded") {
      await remboursement(evenement.data.object as Stripe.Charge);
    }
  } catch (error) {
    // Erreur avant le passage de statut (ex. Supabase indisponible) : Stripe
    // renverra l'événement plus tard, et le traitement sera refait.
    console.error(`Webhook Stripe : échec du traitement de ${evenement.type} (${evenement.id}).`, error);
    return NextResponse.json({ error: "Erreur de traitement" }, { status: 500 });
  }

  return NextResponse.json({ recu: true });
}

async function paiementRecu(session: Stripe.Checkout.Session) {
  const commandeId = session.metadata?.commande_id;
  if (!commandeId) {
    console.error(`Webhook Stripe : session ${session.id} sans commande_id.`);
    return;
  }
  if (session.payment_status !== "paid") {
    console.warn(`Webhook Stripe : session ${session.id} terminée sans paiement (${session.payment_status}).`);
    return;
  }

  const commande = await passerDeStatut(commandeId, "en_attente", "payee");
  if (!commande) {
    // Déjà payée (événement reçu deux fois) ou introuvable : rien à faire.
    // Exception : une commande annulée (abandon ou nettoyage après 24 h) dont le
    // paiement arrive quand même. L'argent est reçu : on prévient la propriétaire,
    // qui décide (remettre la commande en « payée » à la main ou rembourser).
    const actuelle = await getCommandeById(commandeId);
    if (actuelle?.statut === "annulee") {
      console.error(
        `Webhook Stripe : paiement reçu pour la commande annulée ${actuelle.numeroCommande} (session ${session.id}). À vérifier.`
      );
      try {
        await avertirPaiementSurCommandeAnnulee(actuelle, session.amount_total);
      } catch (error) {
        console.error("Webhook Stripe : avis de paiement sur commande annulée non envoyé.", error);
      }
    } else {
      console.info(`Webhook Stripe : commande ${commandeId} non en attente, aucun traitement.`);
    }
    return;
  }

  const totalCents = Math.round(commande.total * 100);
  if (session.amount_total !== null && session.amount_total !== totalCents) {
    console.error(
      `Webhook Stripe : montant payé (${session.amount_total} ¢) différent du total de la commande ${commande.numeroCommande} (${totalCents} ¢). À vérifier.`
    );
  }

  // La commande est payée : à partir d'ici, une erreur est journalisée sans
  // faire échouer le webhook (un nouvel envoi de Stripe ne referait rien).
  const quantites = new Map<string, number>();
  for (const article of commande.articles) {
    const id = article.produit?.id;
    if (id) quantites.set(id, (quantites.get(id) || 0) + article.quantite);
  }
  for (const [produitId, quantite] of Array.from(quantites.entries())) {
    try {
      await decrementerStock(produitId, quantite);
    } catch (error) {
      console.error(
        `Webhook Stripe : baisse du stock impossible pour ${produitId} (${quantite}), commande ${commande.numeroCommande}. À corriger à la main.`,
        error
      );
    }
  }

  try {
    await envoyerCourrielsCommandePayee(commande);
  } catch (error) {
    console.error(`Webhook Stripe : courriels non envoyés pour la commande ${commande.numeroCommande}.`, error);
  }
}

async function sessionExpiree(session: Stripe.Checkout.Session) {
  const commandeId = session.metadata?.commande_id;
  if (!commandeId) return;

  const commande = await passerDeStatut(commandeId, "en_attente", "annulee");
  if (commande) {
    console.info(`Webhook Stripe : commande ${commande.numeroCommande} annulée (paiement abandonné).`);
  }
}

async function remboursement(charge: Stripe.Charge) {
  // Remboursement partiel : la commande reste telle quelle.
  if (!charge.refunded) {
    console.info(
      `Webhook Stripe : remboursement partiel (${charge.amount_refunded} ¢ sur ${charge.amount} ¢) de ${charge.id}, statut inchangé.`
    );
    return;
  }

  // Le paiement ne porte pas le numéro de commande : on le retrouve par la
  // session de paiement, qui a commande_id dans ses métadonnées.
  const paymentIntent =
    typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
  if (!paymentIntent) {
    console.warn(`Webhook Stripe : remboursement de ${charge.id} sans paiement associé.`);
    return;
  }

  const sessions = await stripe.checkout.sessions.list({ payment_intent: paymentIntent, limit: 1 });
  const commandeId = sessions.data[0]?.metadata?.commande_id;
  if (!commandeId) {
    console.warn(`Webhook Stripe : aucune commande trouvée pour le remboursement de ${charge.id}.`);
    return;
  }

  const commande = await annulerCommande(commandeId);
  if (commande) {
    console.info(`Webhook Stripe : commande ${commande.numeroCommande} annulée (remboursement complet).`);
  }
}
