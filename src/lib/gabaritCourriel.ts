// Gabarit commun des courriels (Session G), aux couleurs de DIRECTION-VISUELLE.md.
//
// Contraintes propres au courriel : styles en ligne seulement, mise en page en
// tableaux (Outlook ignore flex et grid), polices web non garanties, d'où des
// polices de repli. Toute valeur venant d'une cliente ou du catalogue doit
// passer par echapperHtml avant d'arriver ici.

export const COULEURS = {
  encre: "#2E1A24",
  fond: "#F4EFF2",
  surface: "#FBF9FA",
  safran: "#E9A200",
  framboise: "#A93F5B",
  lichen: "#6E7F58",
  encreDouce: "#6B5A63", // encre à environ 70 % sur fond pâle, pour le texte secondaire
  trait: "#D9CDD3", // encre à environ 15 %, pour les bordures
} as const;

const POLICE_TITRE = "'Bricolage Grotesque', 'Segoe UI', Arial, sans-serif";
const POLICE_CORPS = "Literata, Georgia, 'Times New Roman', serif";

function urlSite(): string {
  return process.env.NEXT_PUBLIC_SITE_URL || "https://mtoicreations.com";
}

export function formatPrix(prix: number): string {
  return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" }).format(prix);
}

// Titre de section, cadré à gauche.
export function titre(texte: string, taille: 2 | 3 = 3): string {
  const px = taille === 2 ? 24 : 18;
  return `<h${taille} style="margin: 0 0 16px; font-family: ${POLICE_TITRE}; font-size: ${px}px; line-height: 1.3; font-weight: 600; color: ${COULEURS.encre};">${texte}</h${taille}>`;
}

export function paragraphe(html: string, secondaire = false): string {
  return `<p style="margin: 0 0 16px; color: ${secondaire ? COULEURS.encreDouce : COULEURS.encre};">${html}</p>`;
}

// Bloc surélevé : fond surface, bord net, sans rayon ni ombre.
export function bloc(html: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; margin: 0 0 24px;">
  <tr><td style="background: ${COULEURS.surface}; border: 1px solid ${COULEURS.trait}; padding: 24px;">${html}</td></tr>
</table>`;
}

// Bandeau de bonne nouvelle (paiement reçu, commande expédiée) : filet lichen à gauche.
export function bandeau(texte: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; margin: 0 0 24px;">
  <tr><td style="background: ${COULEURS.surface}; border-left: 4px solid ${COULEURS.lichen}; padding: 16px 24px; font-family: ${POLICE_TITRE}; font-size: 18px; font-weight: 600; color: ${COULEURS.encre};">${texte}</td></tr>
</table>`;
}

// Bouton principal : aplat safran, texte encre (jamais de texte safran sur fond pâle).
export function bouton(href: string, texte: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse: collapse; margin: 8px 0 24px;">
  <tr><td style="background: ${COULEURS.safran}; border-radius: 4px;">
    <a href="${href}" style="display: inline-block; padding: 12px 24px; font-family: ${POLICE_TITRE}; font-size: 16px; font-weight: 600; color: ${COULEURS.encre}; text-decoration: none;">${texte}</a>
  </td></tr>
</table>`;
}

export function lien(href: string, texte: string): string {
  return `<a href="${href}" style="color: ${COULEURS.framboise};">${texte}</a>`;
}

// Lignes « libellé … valeur » alignées, en tableau (remplace les display: flex).
export function lignesMontants(lignes: { libelle: string; valeur: string; fort?: boolean }[]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse;">
${lignes
  .map(
    (l) => `  <tr>
    <td style="padding: 4px 0; ${l.fort ? `font-family: ${POLICE_TITRE}; font-size: 18px; font-weight: 600;` : ""} color: ${COULEURS.encre};">${l.libelle}</td>
    <td style="padding: 4px 0; text-align: right; ${l.fort ? `font-family: ${POLICE_TITRE}; font-size: 18px; font-weight: 600; color: ${COULEURS.framboise};` : `color: ${COULEURS.encre};`}">${l.valeur}</td>
  </tr>`
  )
  .join("\n")}
</table>`;
}

export function celluleEntete(texte: string, alignement: "left" | "center" | "right" = "left"): string {
  return `<th style="padding: 8px 12px; text-align: ${alignement}; font-family: ${POLICE_TITRE}; font-size: 14px; font-weight: 600; color: ${COULEURS.encreDouce}; border-bottom: 1px solid ${COULEURS.trait};">${texte}</th>`;
}

export function cellule(html: string, alignement: "left" | "center" | "right" = "left"): string {
  return `<td style="padding: 12px; text-align: ${alignement}; vertical-align: top; border-bottom: 1px dashed ${COULEURS.trait}; color: ${COULEURS.encre};">${html}</td>`;
}

// Page complète : logo, contenu, signature. « apercu » est le court texte que
// les boîtes de réception affichent sous l'objet.
export function pageCourriel({
  apercu,
  contenu,
  signature = true,
}: {
  apercu: string;
  contenu: string;
  signature?: boolean;
}): string {
  const site = urlSite();
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light">
  <title>MToi Créations</title>
</head>
<body style="margin: 0; padding: 0; background: ${COULEURS.fond};">
  <div style="display: none; max-height: 0; overflow: hidden; opacity: 0;">${apercu}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; background: ${COULEURS.fond};">
    <tr><td align="center" style="padding: 40px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; max-width: 600px; font-family: ${POLICE_CORPS}; font-size: 16px; line-height: 1.65; color: ${COULEURS.encre};">
        <tr><td style="padding: 0 0 40px;">
          <a href="${site}" style="text-decoration: none;">
            <img src="${site}/images/logo.png" width="140" alt="MToi Créations" style="display: block; width: 140px; height: auto; border: 0;">
          </a>
        </td></tr>
        <tr><td>
${contenu}
        </td></tr>
        ${
          signature
            ? `<tr><td style="padding: 16px 0 0; border-top: 1px dashed ${COULEURS.trait}; font-size: 14px; line-height: 1.5; color: ${COULEURS.encreDouce};">
          <p style="margin: 0 0 8px;">Des questions? Réponds simplement à ce courriel.</p>
          <p style="margin: 0;"><strong style="font-family: ${POLICE_TITRE}; color: ${COULEURS.encre};">MToi Créations</strong><br>Essentiels lavables fabriqués à la main à Granby<br>${lien(site, "mtoicreations.com")}</p>
        </td></tr>`
            : ""
        }
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
