// Atelier : calcul du prix de revient d'un produit à partir de son patron.
//
// Fichier « pur », sans accès à Supabase : le calcul se fait dans la page.
//
// Tissu : les pièces sont placées en rangées sur la laize (méthode « première
// rangée qui convient, hauteurs décroissantes »), comme on les dispose sur la
// table de coupe. La longueur consommée est la somme des hauteurs de rangées :
// elle inclut donc les chutes, qui sont facturées (décision du 4 décembre 2026).
// Le résultat est une estimation honnête, pas un placement optimal : une
// couturière fait parfois un peu mieux à la main.

import { Materiau, coutUnitaire } from "@/lib/materiauxCalculs";
import { FourniturePatron, Patron, PiecePatron } from "@/lib/patronsCalculs";
import { Pt, cheminSvg, geometrie } from "@/lib/dessinPatron";

// ---------------------------------------------------------------------------
// Placement des pièces sur la laize
// ---------------------------------------------------------------------------

export interface PiecePlacee {
  nom: string;
  x: number; // cm, à partir de la lisière
  y: number; // cm, le long du rouleau
  largeur: number; // dans le sens de la laize
  hauteur: number; // dans le sens du droit fil
  tournee: boolean;
  contour?: string; // tracé SVG de la pièce dessinée, à sa place sur le tissu
}

export interface Placement {
  laizeCm: number;
  longueurCm: number; // longueur de rouleau consommée, chutes comprises
  pieces: PiecePlacee[];
  surfaceUtiliseeCm2: number;
  tauxChute: number; // 0 à 1
  tropLarges: string[]; // pièces qui n'entrent pas dans la laize
}

// largeurCm d'une pièce = dans le sens de la laize ; hauteurCm = le long du rouleau.
// rotationPermise : faux pour un motif à sens unique (les pièces gardent leur sens).
export function placerPieces(
  pieces: PiecePatron[],
  laizeCm: number,
  nbProduits: number,
  rotationPermise: boolean
): Placement {
  const tropLarges: string[] = [];
  const aPlacer: { nom: string; l: number; h: number; tournee: boolean; aire: number; forme?: Pt[]; hauteurForme: number }[] = [];

  for (const p of pieces) {
    // Pièce dessinée : sa vraie forme (ligne de coupe), ramenée au coin de sa boîte.
    let forme: Pt[] | undefined;
    let aire = p.largeurCm * p.hauteurCm;
    if (p.dessin) {
      const g = geometrie(p.dessin);
      forme = g.coupe.map((q) => ({ x: q.x - g.boite.minX, y: q.y - g.boite.minY }));
      aire = g.aireCm2;
    }
    // Orientation : couchée en travers si elle entre (rangée moins haute), sinon debout.
    const options = [{ l: p.largeurCm, h: p.hauteurCm, tournee: false }];
    if (rotationPermise) options.push({ l: p.hauteurCm, h: p.largeurCm, tournee: true });
    const possibles = options.filter((o) => o.l <= laizeCm + 1e-9).sort((a, b) => a.h - b.h);
    if (possibles.length === 0) {
      tropLarges.push(p.nom);
      continue;
    }
    for (let i = 0; i < p.quantite * nbProduits; i++) {
      aPlacer.push({ nom: p.nom, ...possibles[0], aire, forme, hauteurForme: p.hauteurCm });
    }
  }

  // Hauteurs décroissantes, puis largeurs décroissantes.
  aPlacer.sort((a, b) => b.h - a.h || b.l - a.l);

  const rangees: { y: number; h: number; occupe: number }[] = [];
  const placees: PiecePlacee[] = [];
  let longueur = 0;

  for (const piece of aPlacer) {
    // Chaque rangée est au moins aussi haute que la pièce (tri décroissant).
    let rangee = rangees.find((r) => r.occupe + piece.l <= laizeCm + 1e-9);
    if (!rangee) {
      rangee = { y: longueur, h: piece.h, occupe: 0 };
      rangees.push(rangee);
      longueur += piece.h;
    }
    const x0 = rangee.occupe;
    const y0 = rangee.y;
    // Pièce tournée d'un quart de tour (pas retournée : l'endroit du tissu compte).
    const contour = piece.forme
      ? cheminSvg(
          piece.forme.map((q) =>
            piece.tournee ? { x: x0 + piece.hauteurForme - q.y, y: y0 + q.x } : { x: x0 + q.x, y: y0 + q.y }
          )
        )
      : undefined;
    placees.push({ nom: piece.nom, x: x0, y: y0, largeur: piece.l, hauteur: piece.h, tournee: piece.tournee, contour });
    rangee.occupe += piece.l;
  }

  // Surface réellement découpée : la forme dessinée si elle existe, sinon le rectangle.
  const surfaceUtilisee = aPlacer.reduce((s, p) => s + p.aire, 0);
  const surfaceConsommee = laizeCm * longueur;

  return {
    laizeCm,
    longueurCm: longueur,
    pieces: placees,
    surfaceUtiliseeCm2: surfaceUtilisee,
    tauxChute: surfaceConsommee > 0 ? 1 - surfaceUtilisee / surfaceConsommee : 0,
    tropLarges,
  };
}

// ---------------------------------------------------------------------------
// Prix de revient
// ---------------------------------------------------------------------------

export interface ChoixTissu {
  emplacement: string;
  materiau?: Materiau;
  rotationPermise: boolean;
}

export interface LigneTissu {
  emplacement: string;
  materiau?: Materiau;
  placement?: Placement;
  longueurParProduitCm: number;
  coutParProduit: number; // $
  stockSuffisant: boolean;
}

export interface LigneFourniture {
  fourniture: FourniturePatron;
  materiau?: Materiau;
  coutParProduit: number; // $ (0 si aucun matériau associé)
  chiffree: boolean;
}

export interface PrixDeRevient {
  nbProduits: number;
  tissus: LigneTissu[];
  fournitures: LigneFourniture[];
  minutesParProduit: number;
  tempsEnLot: boolean;
  coutTissus: number;
  coutFournitures: number;
  coutMainOeuvre: number;
  total: number; // coût de revient d'un produit, en $
  prixSuggere: number; // total arrondi au dollar supérieur
  avertissements: string[];
}

// Conversion simple entre cm et m pour une fourniture (élastique, biais...).
// Pour toute autre paire d'unités, on suppose la même unité et on le signale.
export function quantiteDansUniteDuMateriau(
  quantite: number,
  unitePatron: string,
  uniteMateriau: string
): { quantite: number; comparable: boolean } {
  const a = unitePatron.trim().toLowerCase();
  const b = uniteMateriau.trim().toLowerCase();
  if (a === b) return { quantite, comparable: true };
  if (a === "cm" && b === "m") return { quantite: quantite / 100, comparable: true };
  if (a === "m" && b === "cm") return { quantite: quantite * 100, comparable: true };
  const unitaires = ["unité", "unite", "unités", "u", ""];
  if (unitaires.includes(a) && unitaires.includes(b)) return { quantite, comparable: true };
  return { quantite, comparable: false };
}

// Emplacements de tissu d'un patron, dans l'ordre où ils apparaissent.
export function emplacementsDuPatron(patron: Patron): string[] {
  return Array.from(new Set(patron.pieces.map((p) => p.tissu || "Extérieur")));
}

// Fourniture de l'inventaire dont le nom ressemble le plus à celle du patron.
export function fournitureProbable(f: FourniturePatron, materiaux: Materiau[]): Materiau | undefined {
  const nom = f.nom.trim().toLowerCase();
  const candidates = materiaux.filter((m) => m.type === "fourniture");
  return (
    candidates.find((m) => m.nom.trim().toLowerCase() === nom) ??
    candidates.find((m) => nom.includes(m.nom.trim().toLowerCase()) || m.nom.trim().toLowerCase().includes(nom))
  );
}

export function calculerPrixDeRevient(params: {
  patron: Patron;
  nbProduits: number;
  tissus: ChoixTissu[];
  fournitures: Record<string, Materiau | undefined>; // par id de fourniture du patron
  tauxHoraireCents: number;
}): PrixDeRevient {
  const { patron, tauxHoraireCents } = params;
  const nb = Math.max(1, Math.floor(params.nbProduits));
  const avertissements: string[] = [];

  // Tissus
  const tissus: LigneTissu[] = params.tissus.map((choix) => {
    const pieces = patron.pieces.filter((p) => (p.tissu || "Extérieur") === choix.emplacement);
    const m = choix.materiau;
    if (!m || !m.laizeCm) {
      avertissements.push(`Aucun tissu choisi pour « ${choix.emplacement} » : son coût n'est pas compté.`);
      return { emplacement: choix.emplacement, materiau: m, longueurParProduitCm: 0, coutParProduit: 0, stockSuffisant: true };
    }
    const placement = placerPieces(pieces, m.laizeCm, nb, choix.rotationPermise);
    if (placement.tropLarges.length > 0) {
      avertissements.push(
        `${placement.tropLarges.join(", ")} : plus large que la laize de « ${m.nom} » (${m.laizeCm} cm), non comptée.`
      );
    }
    const coutParCm = m.quantiteAchetee > 0 ? m.prixPayeCents / 100 / m.quantiteAchetee : 0;
    // Affiché dans la carte du tissu (stockSuffisant), pas dans les avertissements.
    const stockSuffisant = placement.longueurCm <= m.quantiteRestante + 1e-9;
    return {
      emplacement: choix.emplacement,
      materiau: m,
      placement,
      longueurParProduitCm: placement.longueurCm / nb,
      coutParProduit: (placement.longueurCm * coutParCm) / nb,
      stockSuffisant,
    };
  });

  // Fournitures
  const fournitures: LigneFourniture[] = patron.fournitures.map((f) => {
    const m = params.fournitures[f.id];
    if (!m) {
      avertissements.push(`« ${f.nom} » n'est associée à aucune fourniture de l'inventaire : son coût n'est pas compté.`);
      return { fourniture: f, coutParProduit: 0, chiffree: false };
    }
    const { quantite, comparable } = quantiteDansUniteDuMateriau(f.quantite, f.unite, m.unite);
    if (!comparable) {
      avertissements.push(`« ${f.nom} » : unités différentes (${f.unite} et ${m.unite}), le calcul suppose la même unité.`);
    }
    return { fourniture: f, materiau: m, coutParProduit: quantite * coutUnitaire(m), chiffree: true };
  });

  // Main-d'œuvre : le temps en lot s'applique dès que le lot est atteint.
  const tempsEnLot =
    patron.tempsLotMin !== undefined && patron.tailleLot !== undefined && nb >= patron.tailleLot;
  const minutes = tempsEnLot ? patron.tempsLotMin! : patron.tempsUnitaireMin;
  if (minutes === undefined) avertissements.push("Le patron n'a pas de temps de fabrication : la main-d'œuvre n'est pas comptée.");
  const minutesParProduit = minutes ?? 0;

  const coutTissus = tissus.reduce((s, t) => s + t.coutParProduit, 0);
  const coutFournitures = fournitures.reduce((s, f) => s + f.coutParProduit, 0);
  const coutMainOeuvre = (minutesParProduit / 60) * (tauxHoraireCents / 100);
  const total = coutTissus + coutFournitures + coutMainOeuvre;

  return {
    nbProduits: nb,
    tissus,
    fournitures,
    minutesParProduit,
    tempsEnLot,
    coutTissus,
    coutFournitures,
    coutMainOeuvre,
    total,
    // Arrondi au dollar supérieur, après avoir écarté les poussières de calcul.
    prixSuggere: Math.ceil(Math.round(total * 100) / 100),
    avertissements,
  };
}
