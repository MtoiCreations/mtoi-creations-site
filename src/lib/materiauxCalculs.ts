// Atelier : types et calculs du matériel (tissus et fournitures).
//
// Fichier « pur », sans accès à Supabase : il est importé aussi bien par les
// pages admin (navigateur) que par les routes API (serveur).
//
// Le tissu est suivi en LONGUEUR de rouleau, à sa pleine laize, et non en
// surface : c'est ainsi qu'on le consomme réellement. Une coupe qui ne laisse
// qu'une bande trop étroite pour une autre pièce consomme quand même toute la
// longueur coupée. Le calcul de placement viendra avec les patrons (étape 2).

export type TypeMateriau = "tissu" | "fourniture";

export interface Materiau {
  id: string;
  type: TypeMateriau;
  nom: string;
  categorie?: string;
  couleur?: string;
  fournisseur?: string;
  dateAchat?: string; // AAAA-MM-JJ
  photo?: string;
  prixPayeCents: number;
  laizeCm?: number; // tissu seulement
  unite: string; // "cm" pour un tissu
  quantiteAchetee: number;
  quantiteRestante: number;
  notes?: string;
  dateCreation: string;
  dateModification: string;
}

// Ce que le formulaire envoie à l'API (longueurs déjà converties en cm).
export interface MateriauSaisie {
  type: TypeMateriau;
  nom: string;
  categorie?: string;
  couleur?: string;
  fournisseur?: string;
  dateAchat?: string;
  photo?: string;
  prixPayeCents: number;
  laizeCm?: number;
  unite: string;
  quantiteAchetee: number;
  quantiteRestante: number;
  notes?: string;
}

// ---------------------------------------------------------------------------
// Conversions de longueur
// ---------------------------------------------------------------------------

export type UniteLongueur = "cm" | "m" | "po" | "vg";

export const UNITES_LONGUEUR: { valeur: UniteLongueur; libelle: string; cm: number }[] = [
  { valeur: "cm", libelle: "cm", cm: 1 },
  { valeur: "m", libelle: "m", cm: 100 },
  { valeur: "po", libelle: "po", cm: 2.54 },
  { valeur: "vg", libelle: "verge", cm: 91.44 },
];

export function versCm(valeur: number, unite: UniteLongueur): number {
  const facteur = UNITES_LONGUEUR.find((u) => u.valeur === unite)?.cm ?? 1;
  return arrondir(valeur * facteur, 2);
}

export function depuisCm(cm: number, unite: UniteLongueur): number {
  const facteur = UNITES_LONGUEUR.find((u) => u.valeur === unite)?.cm ?? 1;
  return arrondir(cm / facteur, 2);
}

const CM2_PAR_PO2 = 2.54 * 2.54;

// Unités proposées pour une fourniture (texte libre accepté aussi).
export const UNITES_FOURNITURE = ["unité", "paquet", "cm", "m", "bobine", "g"];

// ---------------------------------------------------------------------------
// Coûts
// ---------------------------------------------------------------------------

export interface CoutsTissu {
  surfaceAcheteeM2: number;
  parMetreLineaire: number; // 1 m de long, pleine laize
  parM2: number;
  parCm2: number;
  parPo2: number;
}

// Tous les montants sont en dollars, non arrondis : l'arrondi se fait à
// l'affichage, pour ne pas cumuler les erreurs dans les calculs suivants.
export function coutsTissu(m: Pick<Materiau, "prixPayeCents" | "laizeCm" | "quantiteAchetee">): CoutsTissu | null {
  const laize = m.laizeCm ?? 0;
  const longueur = m.quantiteAchetee;
  if (laize <= 0 || longueur <= 0) return null;

  const prix = m.prixPayeCents / 100;
  const surfaceCm2 = laize * longueur;
  const parCm2 = prix / surfaceCm2;

  return {
    surfaceAcheteeM2: surfaceCm2 / 10000,
    parMetreLineaire: (prix / longueur) * 100,
    parM2: parCm2 * 10000,
    parCm2,
    parPo2: parCm2 * CM2_PAR_PO2,
  };
}

export function coutUnitaire(m: Pick<Materiau, "prixPayeCents" | "quantiteAchetee">): number {
  if (m.quantiteAchetee <= 0) return 0;
  return m.prixPayeCents / 100 / m.quantiteAchetee;
}

// Valeur en dollars de ce qui reste en inventaire.
export function valeurRestante(m: Pick<Materiau, "prixPayeCents" | "quantiteAchetee" | "quantiteRestante">): number {
  return coutUnitaire(m) * m.quantiteRestante;
}

export function proportionRestante(m: Pick<Materiau, "quantiteAchetee" | "quantiteRestante">): number {
  if (m.quantiteAchetee <= 0) return 0;
  return Math.max(0, Math.min(1, m.quantiteRestante / m.quantiteAchetee));
}

// ---------------------------------------------------------------------------
// Validation (partagée par l'API ; le formulaire affiche les mêmes messages)
// ---------------------------------------------------------------------------

function texte(valeur: unknown, max = 200): string | undefined {
  if (typeof valeur !== "string") return undefined;
  const t = valeur.trim();
  return t ? t.slice(0, max) : undefined;
}

function nombre(valeur: unknown): number | undefined {
  const n = typeof valeur === "number" ? valeur : typeof valeur === "string" ? parseFloat(valeur.replace(",", ".")) : NaN;
  return Number.isFinite(n) ? n : undefined;
}

export function validerMateriau(
  body: unknown
): { ok: true; saisie: MateriauSaisie } | { ok: false; erreurs: string[] } {
  const b = (body ?? {}) as Record<string, unknown>;
  const erreurs: string[] = [];

  const type = b.type === "tissu" || b.type === "fourniture" ? b.type : undefined;
  if (!type) erreurs.push("Le type (tissu ou fourniture) est requis.");

  const nom = texte(b.nom, 120);
  if (!nom) erreurs.push("Le nom est requis.");

  const prixPayeCents = nombre(b.prixPayeCents);
  if (prixPayeCents === undefined || prixPayeCents < 0 || !Number.isInteger(prixPayeCents)) {
    erreurs.push("Le prix payé est invalide.");
  }

  const quantiteAchetee = nombre(b.quantiteAchetee);
  if (quantiteAchetee === undefined || quantiteAchetee <= 0) {
    erreurs.push(type === "tissu" ? "La longueur achetée doit être plus grande que zéro." : "La quantité achetée doit être plus grande que zéro.");
  }

  const quantiteRestante = nombre(b.quantiteRestante);
  if (quantiteRestante === undefined || quantiteRestante < 0) {
    erreurs.push("La quantité restante ne peut pas être négative.");
  }

  let laizeCm: number | undefined;
  let unite = texte(b.unite, 30);
  if (type === "tissu") {
    laizeCm = nombre(b.laizeCm);
    if (laizeCm === undefined || laizeCm <= 0) erreurs.push("La laize (largeur du tissu) doit être plus grande que zéro.");
    unite = "cm";
  } else if (!unite) {
    erreurs.push("L'unité est requise.");
  }

  const dateAchat = texte(b.dateAchat, 10);
  if (dateAchat && !/^\d{4}-\d{2}-\d{2}$/.test(dateAchat)) erreurs.push("La date d'achat est invalide.");

  const photo = texte(b.photo, 500);
  if (photo && !photo.startsWith("https://res.cloudinary.com/")) erreurs.push("La photo doit venir du téléversement du site.");

  if (erreurs.length > 0) return { ok: false, erreurs };

  return {
    ok: true,
    saisie: {
      type: type!,
      nom: nom!,
      categorie: texte(b.categorie, 80),
      couleur: texte(b.couleur, 80),
      fournisseur: texte(b.fournisseur, 120),
      dateAchat,
      photo,
      prixPayeCents: prixPayeCents!,
      laizeCm,
      unite: unite!,
      quantiteAchetee: arrondir(quantiteAchetee!, 2),
      quantiteRestante: arrondir(quantiteRestante!, 2),
      notes: texte(b.notes, 2000),
    },
  };
}

// ---------------------------------------------------------------------------
// Affichage
// ---------------------------------------------------------------------------

export function arrondir(n: number, decimales: number): number {
  const f = 10 ** decimales;
  return Math.round(n * f) / f;
}

const formatArgent = new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" });
const formatArgentFin = new Intl.NumberFormat("fr-CA", {
  style: "currency",
  currency: "CAD",
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});
const formatNombre = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 2 });

export function argent(dollars: number): string {
  return formatArgent.format(dollars);
}

// Pour les petits coûts unitaires (par cm², par po²) : quatre décimales.
export function argentFin(dollars: number): string {
  return formatArgentFin.format(dollars);
}

export function quantite(n: number): string {
  return formatNombre.format(n);
}

// « 250 cm » devient « 2,5 m » quand c'est plus lisible.
export function longueurLisible(cm: number): string {
  return cm >= 100 ? `${formatNombre.format(cm / 100)} m` : `${formatNombre.format(cm)} cm`;
}
