import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { echapperHtml as e } from "@/lib/html";

const resend = new Resend(process.env.RESEND_API_KEY);

const EMAIL_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Limitation de fréquence par adresse IP, en mémoire. Sur Netlify, chaque
// instance de fonction a sa propre mémoire : c'est un frein, pas une garantie.
const FENETRE_MS = 10 * 60 * 1000;
const ENVOIS_MAX = 3;
const envoisParIp = new Map<string, number[]>();

function tropDEnvois(ip: string): boolean {
  const maintenant = Date.now();
  const recents = (envoisParIp.get(ip) || []).filter((t) => maintenant - t < FENETRE_MS);
  if (recents.length >= ENVOIS_MAX) {
    envoisParIp.set(ip, recents);
    return true;
  }
  recents.push(maintenant);
  envoisParIp.set(ip, recents);
  if (envoisParIp.size > 5000) envoisParIp.clear();
  return false;
}

function texte(valeur: unknown, max: number): string | undefined {
  if (typeof valeur !== "string") return undefined;
  const nettoye = valeur.trim();
  return nettoye.length > 0 && nettoye.length <= max ? nettoye : undefined;
}

export async function POST(request: NextRequest) {
  try {
    let body: Record<string, unknown>;
    try {
      const brut = await request.json();
      body = brut && typeof brut === "object" ? brut : {};
    } catch {
      return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
    }

    // Champ piège rempli : on répond comme si tout allait bien, sans rien envoyer.
    if (typeof body.siteWeb === "string" && body.siteWeb.trim() !== "") {
      return NextResponse.json({ success: true });
    }

    const nom = texte(body.nom, 100);
    const email = texte(body.email, 200);
    const sujet = texte(body.sujet, 50);
    const message = texte(body.message, 5000);
    if (!nom || !email || !EMAIL_VALIDE.test(email) || !sujet || !message) {
      return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
    }

    const ip = request.headers.get("x-nf-client-connection-ip")
      || request.headers.get("x-forwarded-for")?.split(",")[0].trim()
      || "inconnue";
    if (tropDEnvois(ip)) {
      return NextResponse.json(
        { error: "Trop de messages envoyés. Réessaie dans quelques minutes." },
        { status: 429 }
      );
    }

    const sujets: Record<string, string> = {
      question: "Question sur un produit",
      personnalisation: "Demande de personnalisation",
      commande: "Question sur ma commande",
      collaboration: "Proposition de collaboration",
      autre: "Autre",
    };

    const emailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
      </head>
      <body style="font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.6; color: #1A1A1A; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="text-align: center; margin-bottom: 30px;">
          <h1 style="color: #8B4557; margin: 0;">Nouveau message</h1>
          <p style="color: #6B6B6B;">via le formulaire de contact</p>
        </div>

        <div style="background: #F5F0EB; border-radius: 12px; padding: 24px; margin-bottom: 24px;">
          <p style="margin: 0;"><strong>De :</strong> ${e(nom)}</p>
          <p style="margin: 8px 0;"><strong>Email :</strong> <a href="mailto:${e(email)}">${e(email)}</a></p>
          <p style="margin: 0;"><strong>Sujet :</strong> ${e(sujets[sujet] || sujet)}</p>
        </div>

        <div style="background: #FFF; border: 1px solid #E8E0D8; border-radius: 12px; padding: 24px;">
          <h3 style="margin-top: 0; color: #1A1A1A;">Message</h3>
          <p style="white-space: pre-wrap;">${e(message)}</p>
        </div>

        <div style="margin-top: 24px; padding: 16px; background: #D4A5A5; border-radius: 8px; text-align: center;">
          <a href="mailto:${e(email)}" style="color: #1A1A1A; font-weight: bold; text-decoration: none;">
            Répondre à ${e(nom)}
          </a>
        </div>
      </body>
      </html>
    `;

    // Aucun courriel de confirmation n'est envoyé à l'adresse saisie : elle n'est
    // pas vérifiée, et le formulaire pourrait servir à inonder une adresse tierce.
    if (process.env.RESEND_API_KEY) {
      await resend.emails.send({
        from: process.env.EMAIL_FROM || "MToi Créations <commandes@mtoicreations.com>",
        to: process.env.ORDERS_NOTIFICATION_EMAIL || "mtoicreations@hotmail.com",
        replyTo: email,
        subject: `[Contact] ${sujets[sujet] || sujet} - ${nom}`,
        html: emailHtml,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Erreur envoi contact:", error);
    return NextResponse.json(
      { error: "Erreur lors de l'envoi du message" },
      { status: 500 }
    );
  }
}
