import type { Commande } from "@/types";

// Couleur de chaque statut de commande dans l'admin, uniquement avec les couleurs
// du devis (décision TA-06862) : aplat pour les étapes qui demandent ou marquent
// une action, contour pour les étapes qui en suivent une, texte pâle pour l'annulée.
// Le safran porte toujours un texte encre (jamais du safran sur fond clair).
export const CLASSES_STATUT: Record<Commande["statut"], string> = {
  en_attente: "bg-safran text-encre border border-safran",
  payee: "bg-lichen text-white border border-lichen",
  en_production: "bg-framboise text-white border border-framboise",
  prete: "bg-transparent text-framboise border border-framboise",
  expediee: "bg-encre text-white border border-encre",
  livree: "bg-transparent text-lichen border border-lichen",
  annulee: "bg-transparent text-encre/50 border border-transparent",
};
