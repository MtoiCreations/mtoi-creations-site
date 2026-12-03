// Échappe un texte avant de l'insérer dans du HTML (gabarits de courriels).
// À appliquer à toute donnée saisie par une cliente ou venant du catalogue,
// pour qu'un texte ne puisse pas injecter de balises dans un courriel.
export function echapperHtml(valeur: unknown): string {
  if (valeur === undefined || valeur === null) return "";
  return String(valeur)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
