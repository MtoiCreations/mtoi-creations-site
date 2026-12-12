// Atelier : types, validation et calculs des patrons.
//
// Fichier « pur », sans accès à Supabase : importé par les pages admin
// (navigateur) et par les routes API (serveur). Toutes les dimensions sont
// en centimètres ; l'unité d'affichage (cm ou po) n'est qu'une préférence.

import { arrondir } from "@/lib/materiauxCalculs";
import { DessinPiece, dimensionsDessin, geometrie, validerDessin } from "@/lib/dessinPatron";

export type UniteMesure = "cm" | "po";
export type OriginePatron = "cree" | "achete";

export interface PiecePatron {
  id: string;
  nom: string;
  largeurCm: number;
  hauteurCm: number;
  quantite: number;
  // Emplacement de tissu : « Extérieur », « Doublure »... Au calcul du prix, on
  // choisit un tissu de l'inventaire pour chaque emplacement.
  tissu: string;
  note?: string;
  // Dessin de la pièce (étape 5). S'il existe, largeurCm et hauteurCm sont celles
  // du dessin, marge comprise : c'est lui qui fait foi.
  dessin?: DessinPiece;
}

export interface FourniturePatron {
  id: string;
  nom: string;
  quantite: number;
  unite: string;
  note?: string;
}

export interface EtapePatron {
  id: string;
  texte: string;
}

export interface Patron {
  id: string;
  nom: string;
  origine: OriginePatron;
  produitId?: string;
  description?: string;
  uniteMesure: UniteMesure;
  photos: string[];
  pieces: PiecePatron[];
  fournitures: FourniturePatron[];
  etapes: EtapePatron[];
  notes?: string;
  tempsUnitaireMin?: number;
  tempsLotMin?: number; // par pièce, quand elle en fait plusieurs à la fois
  tailleLot?: number;
  dateCreation: string;
  dateModification: string;
}

export type PatronSaisie = Omit<Patron, "id" | "dateCreation" | "dateModification">;

export const EMPLACEMENTS_TISSU = ["Extérieur", "Doublure", "Intérieur", "Ouatine", "Contraste"];

const CM_PAR_PO = 2.54;

export function versCmMesure(valeur: number, unite: UniteMesure): number {
  return arrondir(unite === "po" ? valeur * CM_PAR_PO : valeur, 2);
}

export function depuisCmMesure(cm: number, unite: UniteMesure): number {
  return arrondir(unite === "po" ? cm / CM_PAR_PO : cm, 2);
}

// Un même patron mélange souvent les unités (une marge en pouces, une bande en
// millimètres) : chaque champ de mesure accepte l'unité tapée avec le nombre.
// L'unité du patron ne sert que de valeur par défaut. Tout reste stocké en cm.
export type UniteSaisie = "cm" | "mm" | "po";

export const UNITES_SAISIE: UniteSaisie[] = ["po", "cm", "mm"];

const SUFFIXES: [RegExp, UniteSaisie][] = [
  [/\s*(mm|millim[eè]tres?)$/, "mm"],
  [/\s*(cm|centim[eè]tres?)$/, "cm"],
  [/\s*(po|pouces?|in|inch|inches|"|''|″)$/, "po"],
];

// Lit une mesure tapée : « 12 », « 4,5 cm », « 12 mm », « 1 1/2 po », « 3/8" »,
// « 1-1/2 ». Sans unité, c'est l'unité par défaut. Retourne la valeur en cm
// (au dix-millième) et l'unité lue, ou null si le texte n'est pas une mesure.
export function lireMesure(texte: string, defaut: UniteSaisie): { cm: number; unite: UniteSaisie } | null {
  let s = texte.trim().toLowerCase().replace(/\s+/g, " ");
  let unite = defaut;
  for (const [re, u] of SUFFIXES) {
    if (re.test(s)) {
      s = s.replace(re, "").trim();
      unite = u;
      break;
    }
  }
  const negatif = s.startsWith("-");
  if (negatif) s = s.slice(1).trim();
  s = s.replace(",", ".");
  const m = s.match(/^(\d+(?:\.\d+)?|\.\d+)?(?:[ -]?(\d+)\/(\d+))?$/);
  if (!m || (!m[1] && !m[2])) return null;
  let valeur = m[1] ? parseFloat(m[1]) : 0;
  if (m[2]) {
    const den = parseInt(m[3], 10);
    if (!den) return null;
    valeur += parseInt(m[2], 10) / den;
  }
  if (!Number.isFinite(valeur)) return null;
  if (negatif) valeur = -valeur;
  const cm = unite === "mm" ? valeur / 10 : unite === "po" ? valeur * CM_PAR_PO : valeur;
  return { cm: arrondir(cm, 4), unite };
}

// Affiche une mesure (en cm) dans l'unité voulue, avec la virgule. Les pouces
// tombant sur un seizième s'écrivent en fraction (« 1 1/2 », « 3/8 »).
export function formaterMesure(cm: number, unite: UniteSaisie): string {
  const signe = cm < 0 ? "-" : "";
  const a = Math.abs(cm);
  if (unite === "po") {
    const po = a / CM_PAR_PO;
    const seiziemes = Math.round(po * 16);
    if (Math.abs(po * 16 - seiziemes) < 0.02) {
      const entier = Math.floor(seiziemes / 16);
      let num = seiziemes % 16;
      let den = 16;
      while (num > 0 && num % 2 === 0) {
        num /= 2;
        den /= 2;
      }
      if (num === 0) return `${signe}${entier}`;
      return `${signe}${entier > 0 ? `${entier} ` : ""}${num}/${den}`;
    }
    return signe + String(arrondir(po, 3)).replace(".", ",");
  }
  const v = unite === "mm" ? arrondir(a * 10, 1) : arrondir(a, 2);
  return signe + String(v).replace(".", ",");
}

export function nouvelId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// Surface des pièces, regroupée par emplacement de tissu (cm², quantités comprises).
// C'est la surface UTILISÉE ; la longueur réellement consommée, chutes comprises,
// dépend de la laize du tissu choisi et sera calculée à l'étape 3.
export function surfacesParTissu(pieces: PiecePatron[]): { tissu: string; cm2: number; nbPieces: number }[] {
  const parTissu = new Map<string, { cm2: number; nbPieces: number }>();
  for (const p of pieces) {
    const cle = p.tissu || "Extérieur";
    const courant = parTissu.get(cle) ?? { cm2: 0, nbPieces: 0 };
    // Pièce dessinée : sa vraie surface ; sinon, le rectangle.
    const aire = p.dessin ? geometrie(p.dessin).aireCm2 : p.largeurCm * p.hauteurCm;
    courant.cm2 += aire * p.quantite;
    courant.nbPieces += p.quantite;
    parTissu.set(cle, courant);
  }
  return Array.from(parTissu, ([tissu, v]) => ({ tissu, ...v }));
}

export function dureeLisible(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

// ---------------------------------------------------------------------------
// Validation (API)
// ---------------------------------------------------------------------------

function texte(v: unknown, max: number): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t ? t.slice(0, max) : undefined;
}

function nombre(v: unknown): number | undefined {
  const n = typeof v === "number" ? v : typeof v === "string" ? parseFloat(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) ? n : undefined;
}

function entierOptionnel(v: unknown, min: number): number | undefined | null {
  if (v === undefined || v === null || v === "") return undefined;
  const n = nombre(v);
  if (n === undefined || !Number.isInteger(n) || n < min) return null; // null = invalide
  return n;
}

function liste(v: unknown, max: number): Record<string, unknown>[] {
  return Array.isArray(v) ? (v.slice(0, max).filter((x) => x && typeof x === "object") as Record<string, unknown>[]) : [];
}

function idValide(v: unknown): string {
  return typeof v === "string" && /^[\w-]{1,64}$/.test(v) ? v : nouvelId();
}

export function validerPatron(body: unknown): { ok: true; saisie: PatronSaisie } | { ok: false; erreurs: string[] } {
  const b = (body ?? {}) as Record<string, unknown>;
  const erreurs: string[] = [];

  const nom = texte(b.nom, 120);
  if (!nom) erreurs.push("Le nom du patron est requis.");

  const pieces: PiecePatron[] = [];
  liste(b.pieces, 100).forEach((p, i) => {
    const nomPiece = texte(p.nom, 80) ?? `Pièce ${i + 1}`;
    const dessin = validerDessin(p.dessin);
    if (dessin === null) {
      erreurs.push(`« ${nomPiece} » : le dessin de la pièce est invalide.`);
      return;
    }
    // Avec un dessin, les dimensions sont recalculées ici plutôt que reçues.
    const dims = dessin ? dimensionsDessin(dessin) : null;
    const largeurCm = dims ? dims.largeurCm : nombre(p.largeurCm);
    const hauteurCm = dims ? dims.hauteurCm : nombre(p.hauteurCm);
    const quantite = nombre(p.quantite);
    if (!largeurCm || largeurCm <= 0 || !hauteurCm || hauteurCm <= 0) {
      erreurs.push(`« ${nomPiece} » : la largeur et la hauteur doivent être plus grandes que zéro.`);
      return;
    }
    if (!quantite || quantite < 1 || !Number.isInteger(quantite)) {
      erreurs.push(`« ${nomPiece} » : la quantité doit être un nombre entier d'au moins 1.`);
      return;
    }
    pieces.push({
      id: idValide(p.id),
      nom: nomPiece,
      largeurCm: arrondir(largeurCm, 2),
      hauteurCm: arrondir(hauteurCm, 2),
      quantite,
      tissu: texte(p.tissu, 40) ?? "Extérieur",
      note: texte(p.note, 500),
      ...(dessin ? { dessin } : {}),
    });
  });

  const fournitures: FourniturePatron[] = [];
  liste(b.fournitures, 50).forEach((f) => {
    const nomF = texte(f.nom, 80);
    if (!nomF) return; // ligne laissée vide : ignorée
    const quantite = nombre(f.quantite);
    if (!quantite || quantite <= 0) {
      erreurs.push(`« ${nomF} » : la quantité doit être plus grande que zéro.`);
      return;
    }
    fournitures.push({
      id: idValide(f.id),
      nom: nomF,
      quantite: arrondir(quantite, 2),
      unite: texte(f.unite, 30) ?? "unité",
      note: texte(f.note, 300),
    });
  });

  const etapes: EtapePatron[] = liste(b.etapes, 100)
    .map((e) => ({ id: idValide(e.id), texte: texte(e.texte, 2000) ?? "" }))
    .filter((e) => e.texte);

  const photos = Array.isArray(b.photos)
    ? (b.photos as unknown[]).filter(
        (p): p is string => typeof p === "string" && p.startsWith("https://res.cloudinary.com/") && p.length <= 500
      ).slice(0, 30)
    : [];

  const tempsUnitaireMin = entierOptionnel(b.tempsUnitaireMin, 0);
  const tempsLotMin = entierOptionnel(b.tempsLotMin, 0);
  const tailleLot = entierOptionnel(b.tailleLot, 2);
  if (tempsUnitaireMin === null) erreurs.push("Le temps de fabrication doit être un nombre entier de minutes.");
  if (tempsLotMin === null) erreurs.push("Le temps en lot doit être un nombre entier de minutes.");
  if (tailleLot === null) erreurs.push("La taille du lot doit être d'au moins 2.");
  // Le temps en lot n'a de sens qu'avec le nombre de pièces du lot, et inversement.
  const lotDonne = tempsLotMin !== undefined && tempsLotMin !== null;
  const tailleDonnee = tailleLot !== undefined && tailleLot !== null;
  if (lotDonne !== tailleDonnee && tempsLotMin !== null && tailleLot !== null) {
    erreurs.push("Pour le temps en lot, indiquez le temps par pièce et le nombre de pièces du lot.");
  }

  if (erreurs.length > 0) return { ok: false, erreurs };

  return {
    ok: true,
    saisie: {
      nom: nom!,
      origine: b.origine === "achete" ? "achete" : "cree",
      produitId: texte(b.produitId, 100),
      description: texte(b.description, 2000),
      uniteMesure: b.uniteMesure === "po" ? "po" : "cm",
      photos,
      pieces,
      fournitures,
      etapes,
      notes: texte(b.notes, 5000),
      tempsUnitaireMin: tempsUnitaireMin ?? undefined,
      tempsLotMin: tempsLotMin ?? undefined,
      tailleLot: tailleLot ?? undefined,
    },
  };
}
