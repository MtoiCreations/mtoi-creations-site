// Atelier : dessin des pièces de patron (étape 5).
//
// Fichier « pur », sans accès à Supabase ni au DOM : importé par l'éditeur, la
// fiche, la page d'impression et la validation côté serveur.
//
// Toutes les coordonnées sont en centimètres, y vers le bas (comme à l'écran).
// Une pièce est un contour fermé de points. Chaque point est une pointe, un point
// arrondi (la courbe y passe en douceur) ou un coin arrondi d'un rayon donné.
// Une pièce symétrique ne garde que sa moitié droite : le premier et le dernier
// point sont sur l'axe (x = 0), et l'autre moitié est son reflet.

import { arrondir } from "@/lib/materiauxCalculs";

export interface PointDessin {
  x: number;
  y: number;
  type?: "arrondi" | "rayon"; // absent = pointe
  rayonCm?: number; // pour type « rayon »
  cran?: boolean;
}

export interface DessinPiece {
  points: PointDessin[];
  symetrique: boolean;
  // Pièce symétrique coupée au pli du tissu : on imprime la moitié seulement.
  surLePli: boolean;
  // Marge de couture ajoutée autour du trait dessiné (0 = le trait est la coupe).
  margeCm: number;
  droitFil: "vertical" | "horizontal";
  // Tracés à l'intérieur de la pièce (pliure, couture, repère de placement) et
  // repères ponctuels (boutonnière, bouton, texte). Coordonnées de la pièce
  // entière : sur une pièce symétrique, ils ne sont pas reflétés.
  lignes?: LigneDessin[];
  reperes?: RepereDessin[];
}

export type TypeLigne = "pliure" | "couture" | "repere";

export const TYPES_LIGNE: { valeur: TypeLigne; libelle: string }[] = [
  { valeur: "pliure", libelle: "Pliure" },
  { valeur: "couture", libelle: "Couture" },
  { valeur: "repere", libelle: "Repère" },
];

export interface LigneDessin {
  type: TypeLigne;
  points: Pt[]; // ligne ouverte, au moins deux points
}

export type RepereDessin =
  | { type: "boutonniere"; x: number; y: number; longueurCm: number; sens: "horizontal" | "vertical" }
  | { type: "bouton"; x: number; y: number; diametreCm: number }
  | { type: "texte"; x: number; y: number; texte: string };

export const LIMITE_LIGNES = 40;
export const LIMITE_POINTS_LIGNE = 50;
export const LIMITE_REPERES = 60;
export const LIMITE_TEXTE_REPERE = 60;

export interface Pt {
  x: number;
  y: number;
}

export interface Boite {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface GeometrieDessin {
  contour: Pt[]; // trait dessiné (ligne de couture si marge), pièce entière
  coupe: Pt[]; // ligne de coupe, pièce entière
  crans: { a: Pt; b: Pt }[]; // petits traits perpendiculaires à la ligne de coupe
  boite: Boite; // de la ligne de coupe
  aireCm2: number; // surface de tissu de la pièce (ligne de coupe)
}

export type FormeDepart = "rectangle" | "arrondi" | "ovale";

export const LIMITE_POINTS = 200;
const EPS = 1e-6;

const r4 = (n: number) => arrondir(n, 4);

// ---------------------------------------------------------------------------
// Formes de départ
// ---------------------------------------------------------------------------

export function formeDeDepart(
  forme: FormeDepart,
  largeur: number,
  hauteur: number,
  rayon: number,
  symetrique: boolean
): PointDessin[] {
  const w = symetrique ? largeur / 2 : largeur;
  const h = hauteur;
  if (forme === "ovale") {
    const a = symetrique ? w : w / 2;
    const b = h / 2;
    const cx = symetrique ? 0 : a;
    const angles = symetrique ? [-90, -45, 0, 45, 90] : [-90, -45, 0, 45, 90, 135, 180, 225];
    return angles.map((deg) => {
      const t = (deg * Math.PI) / 180;
      return { x: r4(cx + a * Math.cos(t)), y: r4(b + b * Math.sin(t)), type: "arrondi" as const };
    });
  }
  const coin = (x: number, y: number): PointDessin =>
    forme === "arrondi" && rayon > 0 ? { x, y, type: "rayon", rayonCm: rayon } : { x, y };
  return symetrique
    ? [{ x: 0, y: 0 }, coin(r4(w), 0), coin(r4(w), r4(h)), { x: 0, y: r4(h) }]
    : [coin(0, 0), coin(r4(w), 0), coin(r4(w), r4(h)), coin(0, r4(h))];
}

// ---------------------------------------------------------------------------
// Construction du contour
// ---------------------------------------------------------------------------

// Les points de la pièce entière : la moitié dessinée, puis son reflet.
export function pointsComplets(d: Pick<DessinPiece, "points" | "symetrique">): PointDessin[] {
  if (!d.symetrique) return d.points;
  const reflet = d.points
    .slice(1, -1)
    .reverse()
    .map((p) => ({ ...p, x: -p.x }));
  return [...d.points, ...reflet];
}

const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
const long = (a: Pt) => Math.hypot(a.x, a.y);
const unit = (a: Pt): Pt => {
  const l = long(a);
  return l < EPS ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l };
};

interface Sommet {
  p: Pt;
  lisse: boolean;
  source: number; // index du point d'origine (pièce entière)
  repere: boolean; // position qui représente le point d'origine (milieu de l'arc pour un coin arrondi)
}

// Remplace chaque coin arrondi par un arc de cercle tangent aux deux côtés.
function developperRayons(points: PointDessin[]): Sommet[] {
  const n = points.length;
  const sortie: Sommet[] = [];
  points.forEach((pt, i) => {
    const p = { x: pt.x, y: pt.y };
    if (pt.type !== "rayon" || !(pt.rayonCm! > 0)) {
      sortie.push({ p, lisse: pt.type === "arrondi", source: i, repere: true });
      return;
    }
    const a = points[(i - 1 + n) % n];
    const b = points[(i + 1) % n];
    const versA = sub(a, p);
    const versB = sub(b, p);
    const u = unit(versA);
    const v = unit(versB);
    const cos = Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y));
    const theta = Math.acos(cos);
    if (theta < 0.01 || theta > Math.PI - 0.01) {
      sortie.push({ p, lisse: false, source: i, repere: true });
      return;
    }
    // Distance du coin aux points de tangence, limitée à la moitié de chaque côté
    // (deux coins arrondis sur le même côté ne se chevauchent pas).
    let d = pt.rayonCm! / Math.tan(theta / 2);
    const dMax = Math.min(long(versA), long(versB)) / 2;
    if (d > dMax) d = dMax;
    const r = d * Math.tan(theta / 2);
    const t1 = add(p, mul(u, d));
    const t2 = add(p, mul(v, d));
    const bissectrice = unit(add(u, v));
    const centre = add(p, mul(bissectrice, r / Math.sin(theta / 2)));
    const a1 = Math.atan2(t1.y - centre.y, t1.x - centre.x);
    let delta = Math.atan2(t2.y - centre.y, t2.x - centre.x) - a1;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    const pas = Math.max(4, Math.ceil((Math.abs(delta) * r) / 0.25));
    for (let k = 0; k <= pas; k++) {
      const ang = a1 + (delta * k) / pas;
      sortie.push({
        p: { x: centre.x + r * Math.cos(ang), y: centre.y + r * Math.sin(ang) },
        lisse: false,
        source: i,
        repere: k === Math.round(pas / 2),
      });
    }
  });
  return sortie;
}

// Contour échantillonné (polyligne fermée, sans répéter le premier point) et,
// pour chaque point d'origine, l'index de sa position dans la polyligne.
export function echantillonner(points: PointDessin[]): { poly: Pt[]; indexSource: number[] } {
  const sommets = developperRayons(points);
  const n = sommets.length;
  const poly: Pt[] = [];
  const indexSource: number[] = new Array(points.length).fill(-1);
  if (n === 0) return { poly, indexSource };

  // Direction de la tangente d'un point lisse : du voisin précédent au suivant.
  const direction = (i: number): Pt =>
    unit(sub(sommets[(i + 1) % n].p, sommets[(i - 1 + n) % n].p));

  for (let i = 0; i < n; i++) {
    const s0 = sommets[i];
    const s1 = sommets[(i + 1) % n];
    const p0 = s0.p;
    const p1 = s1.p;
    if (s0.repere) indexSource[s0.source] = poly.length;
    poly.push(p0);
    if (!s0.lisse && !s1.lisse) continue; // segment droit
    // Poignées : un tiers de la corde, dans la direction de la tangente
    // (proportionnel à la longueur du côté, ce qui évite les boucles).
    const corde = long(sub(p1, p0));
    if (corde < EPS) continue;
    const c1 = s0.lisse ? add(p0, mul(direction(i), corde / 3)) : add(p0, mul(sub(p1, p0), 1 / 3));
    const c2 = s1.lisse ? sub(p1, mul(direction((i + 1) % n), corde / 3)) : sub(p1, mul(sub(p1, p0), 1 / 3));
    const pas = Math.min(64, Math.max(4, Math.ceil(corde / 0.25)));
    for (let k = 1; k < pas; k++) {
      const t = k / pas;
      const u = 1 - t;
      poly.push({
        x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p1.x,
        y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p1.y,
      });
    }
  }
  return { poly, indexSource };
}

// ---------------------------------------------------------------------------
// Mesures et opérations sur les polygones
// ---------------------------------------------------------------------------

export function aireSignee(poly: Pt[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

export function boite(poly: Pt[]): Boite {
  if (poly.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

function nettoyer(poly: Pt[]): Pt[] {
  const sortie: Pt[] = [];
  for (const p of poly) {
    const der = sortie[sortie.length - 1];
    if (!der || long(sub(p, der)) > 1e-4) sortie.push(p);
  }
  while (sortie.length > 1 && long(sub(sortie[0], sortie[sortie.length - 1])) <= 1e-4) sortie.pop();
  return sortie;
}

function normalesExterieures(p: Pt[]): Pt[] {
  const signe = aireSignee(p) >= 0 ? 1 : -1;
  return p.map((a, i) => {
    const d = unit(sub(p[(i + 1) % p.length], a));
    return signe > 0 ? { x: d.y, y: -d.x } : { x: -d.y, y: d.x };
  });
}

// Ajoute la marge de couture : décale le contour vers l'extérieur. Coins
// saillants en onglet (comme on trace une marge à la règle), sauf les pointes
// très aiguës, coupées en biseau pour ne pas s'étirer à l'infini.
export function decaler(poly: Pt[], marge: number): Pt[] {
  const p = nettoyer(poly);
  if (marge <= 0 || p.length < 3) return p;
  const n = p.length;
  const signe = aireSignee(p) >= 0 ? 1 : -1;
  const normales = normalesExterieures(p);
  const sortie: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const n1 = normales[(i - 1 + n) % n];
    const n2 = normales[i];
    const d1 = sub(p[i], p[(i - 1 + n) % n]);
    const d2 = sub(p[(i + 1) % n], p[i]);
    const saillant = (d1.x * d2.y - d1.y * d2.x) * signe > 0;
    const cos = n1.x * n2.x + n1.y * n2.y;
    if (1 + cos < 1e-6) {
      sortie.push(add(p[i], mul(n1, marge)));
    } else if (saillant && 1 + cos < 0.3) {
      sortie.push(add(p[i], mul(n1, marge)), add(p[i], mul(n2, marge)));
    } else {
      let v = mul(add(n1, n2), marge / (1 + cos));
      if (long(v) > 4 * marge) v = mul(unit(v), 4 * marge);
      sortie.push(add(p[i], v));
    }
  }
  return sortie;
}

// Garde la partie du polygone où x ≥ 0 (moitié d'une pièce coupée au pli).
export function couperAuPli(poly: Pt[]): Pt[] {
  const sortie: Pt[] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const aDedans = a.x >= -EPS;
    const bDedans = b.x >= -EPS;
    if (aDedans) sortie.push(a);
    if (aDedans !== bDedans) {
      const t = a.x / (a.x - b.x);
      sortie.push({ x: 0, y: a.y + (b.y - a.y) * t });
    }
  }
  return sortie;
}

// Normale extérieure moyenne autour d'un point de la polyligne.
function normaleAu(poly: Pt[], i: number): Pt {
  const n = poly.length;
  const normales = normalesExterieures([poly[(i - 1 + n) % n], poly[i], poly[(i + 1) % n]]);
  // Le petit triangle peut être orienté à l'envers du contour : on se fie au
  // contour entier pour le sens.
  const signeContour = aireSignee(poly) >= 0 ? 1 : -1;
  const signeTri = aireSignee([poly[(i - 1 + n) % n], poly[i], poly[(i + 1) % n]]) >= 0 ? 1 : -1;
  const m = unit(add(normales[0], normales[1]));
  return signeContour === signeTri ? m : mul(m, -1);
}

export function geometrie(d: DessinPiece): GeometrieDessin {
  const complets = pointsComplets(d);
  const { poly, indexSource } = echantillonner(complets);
  const contour = nettoyer(poly);
  const marge = Math.max(0, d.margeCm || 0);
  const coupe = marge > 0 ? decaler(contour, marge) : contour;

  const crans: { a: Pt; b: Pt }[] = [];
  complets.forEach((pt, i) => {
    if (!pt.cran || indexSource[i] < 0) return;
    const sur = poly[indexSource[i]];
    const idx = contour.findIndex((c) => Math.abs(c.x - sur.x) < 1e-4 && Math.abs(c.y - sur.y) < 1e-4);
    if (idx < 0) return;
    const nrm = normaleAu(contour, idx);
    const surCoupe = add(sur, mul(nrm, marge));
    const profondeur = marge > 0 ? Math.min(0.6, marge * 0.8) : 0.5;
    crans.push({ a: add(surCoupe, mul(nrm, 0.3)), b: sub(surCoupe, mul(nrm, profondeur)) });
  });

  return { contour, coupe, crans, boite: boite(coupe), aireCm2: Math.abs(aireSignee(coupe)) };
}

// Largeur et hauteur de la pièce, marge comprise, arrondies au centième de
// millimètre supérieur : ce sont elles que le calcul du placement utilise. Assez
// fin pour que les mesures en pouces restent nettes (6 5/8 po reste 6,625 po).
export function dimensionsDessin(d: DessinPiece): { largeurCm: number; hauteurCm: number } {
  const b = geometrie(d).boite;
  const haut = (v: number) => Math.ceil(v * 1000 - 1e-2) / 1000;
  return { largeurCm: haut(b.maxX - b.minX), hauteurCm: haut(b.maxY - b.minY) };
}

export function cheminSvg(poly: Pt[], ferme = true): string {
  if (poly.length === 0) return "";
  const f = (n: number) => String(Math.round(n * 1000) / 1000);
  return `M${poly.map((p) => `${f(p.x)} ${f(p.y)}`).join("L")}${ferme ? "Z" : ""}`;
}

// ---------------------------------------------------------------------------
// Marquages : le dessin d'une pièce en SVG (unités : cm)
// ---------------------------------------------------------------------------

export interface OptionsMarquage {
  nom: string;
  quantite: number;
  tissu: string;
  // Texte de la marge, déjà dans l'unité du patron (« 1 cm », « 0,375 po »).
  margeLisible?: string;
  etiquettes: boolean;
  auPli: boolean; // n'afficher que la moitié (pièce coupée au pli)
  epaisseur: number; // épaisseur du trait, en cm
  couleurTrait?: string;
  couleurRepere?: string;
  fond?: string;
}

function echapper(t: string): string {
  return t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

// Partie imprimée : la pièce entière, ou sa moitié au pli.
export function geometrieImprimee(d: DessinPiece, g = geometrie(d)) {
  const auPli = d.symetrique && d.surLePli;
  const coupe = auPli ? couperAuPli(g.coupe) : g.coupe;
  const contour = auPli ? couperAuPli(g.contour) : g.contour;
  const crans = auPli ? g.crans.filter((c) => c.a.x > -EPS && c.b.x > -EPS) : g.crans;
  return { auPli, coupe, contour, crans, boite: boite(coupe) };
}

// Garde la partie d'une ligne ouverte où x ≥ 0 (pièce imprimée au pli) ; une
// ligne qui traverse l'axe peut donner plusieurs morceaux.
export function couperLigneAuPli(points: Pt[]): Pt[][] {
  const morceaux: Pt[][] = [];
  let courant: Pt[] = [];
  points.forEach((b, i) => {
    const bDedans = b.x >= -EPS;
    if (i > 0) {
      const a = points[i - 1];
      const aDedans = a.x >= -EPS;
      if (aDedans !== bDedans) {
        const t = a.x / (a.x - b.x);
        const coupe = { x: 0, y: a.y + (b.y - a.y) * t };
        if (aDedans) {
          courant.push(coupe);
          morceaux.push(courant);
          courant = [];
        } else {
          courant = [coupe];
        }
      }
    }
    if (bDedans) courant.push(b);
  });
  if (courant.length > 0) morceaux.push(courant);
  return morceaux.filter((m) => m.length >= 2);
}

// Lignes intérieures et repères, en SVG (unités : cm). « e » est l'épaisseur
// de base du trait ; l'éditeur passe un pixel écran, l'impression 0,3 mm.
export function marquesInterieuresSvg(d: DessinPiece, e: number, couleur = "#2E1A24", auPli = false): string {
  const f = (n: number) => String(Math.round(n * 1000) / 1000);
  const morceaux: string[] = [];
  const styles: Record<TypeLigne, string> = {
    // Trait mixte, comme l'axe d'une pièce au pli.
    pliure: `stroke-width="${f(e * 1.4)}" stroke-dasharray="${f(e * 14)} ${f(e * 4)} ${f(e * 2)} ${f(e * 4)}"`,
    // Tirets plus longs et plus espacés que la ligne de couture du contour.
    couture: `stroke-width="${f(e * 1.2)}" stroke-dasharray="${f(e * 12)} ${f(e * 7)}"`,
    repere: `stroke-width="${f(e)}"`,
  };
  for (const l of d.lignes ?? []) {
    const parties = auPli ? couperLigneAuPli(l.points) : [l.points];
    for (const pts of parties) {
      morceaux.push(
        `<path d="${cheminSvg(pts, false)}" fill="none" stroke="${couleur}" ${styles[l.type]} stroke-linecap="round" stroke-linejoin="round"/>`
      );
    }
  }
  for (const r of d.reperes ?? []) {
    if (auPli && r.x < -EPS) continue;
    if (r.type === "boutonniere") {
      const demi = r.longueurCm / 2;
      const barre = Math.min(0.5, r.longueurCm / 3) / 2;
      const chemin =
        r.sens === "horizontal"
          ? `M${f(r.x - demi)} ${f(r.y)}H${f(r.x + demi)}M${f(r.x - demi)} ${f(r.y - barre)}V${f(r.y + barre)}M${f(r.x + demi)} ${f(r.y - barre)}V${f(r.y + barre)}`
          : `M${f(r.x)} ${f(r.y - demi)}V${f(r.y + demi)}M${f(r.x - barre)} ${f(r.y - demi)}H${f(r.x + barre)}M${f(r.x - barre)} ${f(r.y + demi)}H${f(r.x + barre)}`;
      morceaux.push(`<path d="${chemin}" fill="none" stroke="${couleur}" stroke-width="${f(e * 1.6)}" stroke-linecap="round"/>`);
    } else if (r.type === "bouton") {
      const rayon = r.diametreCm / 2;
      const bras = rayon * 0.7;
      morceaux.push(
        `<circle cx="${f(r.x)}" cy="${f(r.y)}" r="${f(rayon)}" fill="none" stroke="${couleur}" stroke-width="${f(e * 1.2)}"/>` +
          `<path d="M${f(r.x - bras)} ${f(r.y)}H${f(r.x + bras)}M${f(r.x)} ${f(r.y - bras)}V${f(r.y + bras)}" stroke="${couleur}" stroke-width="${f(e)}"/>`
      );
    } else {
      morceaux.push(
        `<text x="${f(r.x)}" y="${f(r.y - 0.25)}" font-size="0.9" fill="${couleur}" font-family="sans-serif" text-anchor="middle">${echapper(r.texte)}</text>`
      );
    }
  }
  return morceaux.join("");
}

export function marquagesSvg(d: DessinPiece, o: OptionsMarquage): string {
  const g = geometrie(d);
  const imp = o.auPli ? geometrieImprimee(d, g) : { coupe: g.coupe, contour: g.contour, crans: g.crans, boite: g.boite };
  const trait = o.couleurTrait ?? "#2E1A24";
  const repere = o.couleurRepere ?? "#6E7F58";
  const e = o.epaisseur;
  const f = (n: number) => String(Math.round(n * 1000) / 1000);
  const morceaux: string[] = [];
  const b = imp.boite;
  const L = b.maxX - b.minX;
  const H = b.maxY - b.minY;

  // Ligne de coupe (pleine) et, s'il y a une marge, ligne de couture (pointillée).
  morceaux.push(
    `<path d="${cheminSvg(imp.coupe)}" fill="${o.fond ?? "none"}" stroke="${trait}" stroke-width="${f(e * 1.6)}" stroke-linejoin="round"/>`
  );
  if (d.margeCm > 0) {
    morceaux.push(
      `<path d="${cheminSvg(imp.contour)}" fill="none" stroke="${trait}" stroke-width="${f(e)}" stroke-dasharray="${f(e * 8)} ${f(e * 5)}" stroke-linejoin="round"/>`
    );
  }
  for (const c of imp.crans) {
    morceaux.push(
      `<line x1="${f(c.a.x)}" y1="${f(c.a.y)}" x2="${f(c.b.x)}" y2="${f(c.b.y)}" stroke="${trait}" stroke-width="${f(e * 1.6)}"/>`
    );
  }

  morceaux.push(marquesInterieuresSvg(d, e, trait, o.auPli));

  // Pli : trait mixte le long de l'axe, et flèches vers le pli.
  if (o.auPli) {
    const ys = imp.coupe.filter((p) => Math.abs(p.x) < 1e-3).map((p) => p.y);
    if (ys.length >= 2) {
      const y1 = Math.min(...ys);
      const y2 = Math.max(...ys);
      morceaux.push(
        `<line x1="0" y1="${f(y1)}" x2="0" y2="${f(y2)}" stroke="${repere}" stroke-width="${f(e * 2.4)}" stroke-dasharray="${f(e * 14)} ${f(e * 4)} ${f(e * 2)} ${f(e * 4)}"/>`
      );
      const dx = Math.min(2, L / 4);
      const ya = y1 + (y2 - y1) * 0.25;
      const yb = y1 + (y2 - y1) * 0.75;
      morceaux.push(
        `<path d="M0 ${f(ya)}H${f(dx)}V${f(yb)}H0M${f(e * 6)} ${f(ya - e * 4)}L0 ${f(ya)}L${f(e * 6)} ${f(ya + e * 4)}M${f(e * 6)} ${f(yb - e * 4)}L0 ${f(yb)}L${f(e * 6)} ${f(yb + e * 4)}" fill="none" stroke="${repere}" stroke-width="${f(e)}"/>`
      );
      if (o.etiquettes) {
        const taille = Math.min(0.45, (y2 - y1) / 20);
        morceaux.push(
          `<text x="${f(dx + 0.3)}" y="${f((y1 + y2) / 2)}" font-size="${f(taille)}" fill="${repere}" font-family="sans-serif" transform="rotate(90 ${f(dx + 0.3)} ${f((y1 + y2) / 2)})" text-anchor="middle">Placer sur le pli</text>`
        );
      }
    }
  }

  // Droit fil : flèche à deux pointes, au milieu de la pièce.
  const cx = o.auPli ? b.minX + L * 0.6 : (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const vertical = d.droitFil !== "horizontal";
  const demi = Math.min(12, (vertical ? H : L) * 0.3);
  const pointe = Math.min(0.6, demi / 3);
  if (demi > 0.5) {
    const [x1, y1, x2, y2] = vertical ? [cx, cy - demi, cx, cy + demi] : [cx - demi, cy, cx + demi, cy];
    const fl = vertical
      ? `M${f(x1 - pointe / 2)} ${f(y1 + pointe)}L${f(x1)} ${f(y1)}L${f(x1 + pointe / 2)} ${f(y1 + pointe)}M${f(x2 - pointe / 2)} ${f(y2 - pointe)}L${f(x2)} ${f(y2)}L${f(x2 + pointe / 2)} ${f(y2 - pointe)}`
      : `M${f(x1 + pointe)} ${f(y1 - pointe / 2)}L${f(x1)} ${f(y1)}L${f(x1 + pointe)} ${f(y1 + pointe / 2)}M${f(x2 - pointe)} ${f(y2 - pointe / 2)}L${f(x2)} ${f(y2)}L${f(x2 - pointe)} ${f(y2 + pointe / 2)}`;
    morceaux.push(
      `<path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}${fl}" fill="none" stroke="${repere}" stroke-width="${f(e * 1.4)}" stroke-linecap="round" stroke-linejoin="round"/>`
    );
  }

  if (o.etiquettes) {
    const taille = Math.max(0.2, Math.min(0.7, Math.min(L, H) / 14));
    const decalage = vertical ? taille * 0.8 : 0;
    const x = cx + decalage;
    const y0 = vertical ? cy - taille * 1.2 : cy - demi * 0 - taille * 2.6;
    const lignes = [
      { t: o.nom, k: 1, gras: true },
      { t: `Couper ${o.quantite}${o.auPli ? " au pli" : ""} · ${o.tissu}`, k: 0.6, gras: false },
      ...(d.margeCm > 0 && o.margeLisible ? [{ t: `Marge de couture ${o.margeLisible} comprise`, k: 0.5, gras: false }] : []),
    ];
    let y = y0;
    for (const l of lignes) {
      y += taille * l.k * 1.3;
      morceaux.push(
        `<text x="${f(x)}" y="${f(y)}" font-size="${f(taille * l.k)}" fill="${trait}" font-family="sans-serif"${l.gras ? ' font-weight="bold"' : ""}>${echapper(l.t)}</text>`
      );
    }
  }
  return morceaux.join("");
}

// Fichier SVG à taille réelle d'une pièce (à ouvrir, imprimer ou envoyer).
export function svgTailleReelle(d: DessinPiece, o: Omit<OptionsMarquage, "etiquettes" | "auPli" | "epaisseur">): string {
  const imp = geometrieImprimee(d);
  const marge = 1;
  const x = imp.boite.minX - marge;
  const y = imp.boite.minY - marge;
  const w = imp.boite.maxX - imp.boite.minX + 2 * marge;
  const h = imp.boite.maxY - imp.boite.minY + 2 * marge;
  const f = (n: number) => String(Math.round(n * 1000) / 1000);
  const corps = marquagesSvg(d, { ...o, etiquettes: true, auPli: imp.auPli, epaisseur: 0.03 });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${f(w)}cm" height="${f(h)}cm" viewBox="${f(x)} ${f(y)} ${f(w)} ${f(h)}">${corps}</svg>\n`;
}

// ---------------------------------------------------------------------------
// Validation (API)
// ---------------------------------------------------------------------------

function nombreFini(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

// undefined : pas de dessin ; null : dessin invalide.
export function validerDessin(v: unknown): DessinPiece | undefined | null {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "object") return null;
  const b = v as Record<string, unknown>;
  if (!Array.isArray(b.points) || b.points.length < 3 || b.points.length > LIMITE_POINTS) return null;
  const symetrique = b.symetrique === true;

  const points: PointDessin[] = [];
  for (const brut of b.points as unknown[]) {
    if (!brut || typeof brut !== "object") return null;
    const p = brut as Record<string, unknown>;
    let x = nombreFini(p.x);
    const y = nombreFini(p.y);
    if (x === undefined || y === undefined || Math.abs(x) > 1000 || Math.abs(y) > 1000) return null;
    if (symetrique && x < 0) x = 0;
    const point: PointDessin = { x: r4(x), y: r4(y) };
    if (p.type === "arrondi") point.type = "arrondi";
    if (p.type === "rayon") {
      const r = nombreFini(p.rayonCm);
      if (r === undefined || r <= 0 || r > 200) return null;
      point.type = "rayon";
      point.rayonCm = r4(r);
    }
    if (p.cran === true) point.cran = true;
    points.push(point);
  }
  if (symetrique) {
    points[0].x = 0;
    points[points.length - 1].x = 0;
  }

  const marge = b.margeCm === undefined ? 0 : nombreFini(b.margeCm);
  if (marge === undefined || marge < 0 || marge > 10) return null;

  const lignes = validerLignes(b.lignes);
  const reperes = validerReperes(b.reperes);
  if (lignes === null || reperes === null) return null;

  const dessin: DessinPiece = {
    points,
    symetrique,
    surLePli: symetrique && b.surLePli === true,
    margeCm: r4(marge),
    droitFil: b.droitFil === "horizontal" ? "horizontal" : "vertical",
    ...(lignes.length > 0 ? { lignes } : {}),
    ...(reperes.length > 0 ? { reperes } : {}),
  };
  const { largeurCm, hauteurCm } = dimensionsDessin(dessin);
  if (!(largeurCm > 0) || !(hauteurCm > 0)) return null;
  return dessin;
}

function coordonnee(v: unknown): number | undefined {
  const n = nombreFini(v);
  return n === undefined || Math.abs(n) > 1000 ? undefined : r4(n);
}

function mesurePositive(v: unknown, max: number): number | undefined {
  const n = nombreFini(v);
  return n === undefined || n <= 0 || n > max ? undefined : r4(n);
}

// Liste vide si absente ; null si invalide.
function validerLignes(v: unknown): LigneDessin[] | null {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > LIMITE_LIGNES) return null;
  const lignes: LigneDessin[] = [];
  for (const brut of v as unknown[]) {
    if (!brut || typeof brut !== "object") return null;
    const l = brut as Record<string, unknown>;
    if (l.type !== "pliure" && l.type !== "couture" && l.type !== "repere") return null;
    if (!Array.isArray(l.points) || l.points.length < 2 || l.points.length > LIMITE_POINTS_LIGNE) return null;
    const points: Pt[] = [];
    for (const p of l.points as unknown[]) {
      if (!p || typeof p !== "object") return null;
      const x = coordonnee((p as Record<string, unknown>).x);
      const y = coordonnee((p as Record<string, unknown>).y);
      if (x === undefined || y === undefined) return null;
      points.push({ x, y });
    }
    lignes.push({ type: l.type, points });
  }
  return lignes;
}

function validerReperes(v: unknown): RepereDessin[] | null {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > LIMITE_REPERES) return null;
  const reperes: RepereDessin[] = [];
  for (const brut of v as unknown[]) {
    if (!brut || typeof brut !== "object") return null;
    const r = brut as Record<string, unknown>;
    const x = coordonnee(r.x);
    const y = coordonnee(r.y);
    if (x === undefined || y === undefined) return null;
    if (r.type === "boutonniere") {
      const longueurCm = mesurePositive(r.longueurCm, 50);
      if (longueurCm === undefined) return null;
      reperes.push({ type: "boutonniere", x, y, longueurCm, sens: r.sens === "vertical" ? "vertical" : "horizontal" });
    } else if (r.type === "bouton") {
      const diametreCm = mesurePositive(r.diametreCm, 20);
      if (diametreCm === undefined) return null;
      reperes.push({ type: "bouton", x, y, diametreCm });
    } else if (r.type === "texte") {
      const texte = typeof r.texte === "string" ? r.texte.trim().slice(0, LIMITE_TEXTE_REPERE) : "";
      if (!texte) return null;
      reperes.push({ type: "texte", x, y, texte });
    } else {
      return null;
    }
  }
  return reperes;
}
