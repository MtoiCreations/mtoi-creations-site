"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, Minus, Plus, Redo2, Trash2, Undo2 } from "lucide-react";
import { arrondir } from "@/lib/materiauxCalculs";
import { UniteMesure, versCmMesure } from "@/lib/patronsCalculs";
import {
  DessinPiece,
  FormeDepart,
  LIMITE_POINTS,
  PointDessin,
  Pt,
  cheminSvg,
  dimensionsDessin,
  formeDeDepart,
  geometrie,
  pointsComplets,
} from "@/lib/dessinPatron";

// Éditeur plein écran d'une pièce de patron, pensé pour le doigt :
// - toucher un point le sélectionne, le glisser le déplace (aimanté à la grille);
// - toucher un petit « + » entre deux points en ajoute un;
// - glisser ailleurs déplace la vue, pincer zoome;
// - les valeurs exactes se tapent dans le panneau du bas.

interface Props {
  nomPiece: string;
  unite: UniteMesure;
  initial?: DessinPiece;
  // Dimensions déjà saisies (cm), proposées pour la forme de départ.
  largeurCm?: number;
  hauteurCm?: number;
  onTerminer: (dessin: DessinPiece) => void;
  onAnnuler: () => void;
}

const champ =
  "w-full rounded border border-encre/25 bg-surface px-3 py-2 text-base text-encre focus:outline-none focus:ring-2 focus:ring-framboise";
const bouton = "flex items-center justify-center gap-2 rounded border border-encre/25 bg-surface px-3 py-2 text-sm text-encre disabled:opacity-40";
const boutonActif = "border-encre bg-encre text-fond";

const PAS_CM = [0.1, 0.5, 1];
const PAS_PO = [1 / 16, 1 / 8, 1 / 4];
const MARGES_CM = [0, 0.6, 1, 1.5];
const MARGES_PO = [0, 1 / 4, 3 / 8, 1 / 2, 5 / 8];

function lire(s: string): number {
  const n = parseFloat(s.replace(",", ".").replace(/\s/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

// Affichage d'une mesure en cm, dans l'unité du patron.
function mesure(cm: number, unite: UniteMesure): string {
  const v = unite === "po" ? arrondir(cm / 2.54, 3) : arrondir(cm, 2);
  return String(v).replace(".", ",");
}

function fractionPo(po: number): string {
  const huitiemes: Record<number, string> = { 0.0625: "1/16", 0.125: "1/8", 0.25: "1/4", 0.375: "3/8", 0.5: "1/2", 0.625: "5/8" };
  return huitiemes[po] ?? String(po).replace(".", ",");
}

// Champ numérique qui garde le texte pendant la frappe et n'applique la valeur
// qu'à la sortie du champ (ou à « Entrée »).
function ChampMesure({
  id,
  libelle,
  valeurCm,
  unite,
  desactive,
  onValider,
}: {
  id: string;
  libelle: string;
  valeurCm: number;
  unite: UniteMesure;
  desactive?: boolean;
  onValider: (cm: number) => void;
}) {
  const [texte, setTexte] = useState(mesure(valeurCm, unite));
  useEffect(() => setTexte(mesure(valeurCm, unite)), [valeurCm, unite]);
  const valider = () => {
    const n = lire(texte);
    if (Number.isNaN(n)) return setTexte(mesure(valeurCm, unite));
    const cm = versCmMesure(n, unite);
    if (Math.abs(cm - valeurCm) > 1e-4) onValider(cm);
  };
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm text-encre/70">
        {libelle} ({unite})
      </label>
      <input
        id={id}
        inputMode="decimal"
        value={texte}
        disabled={desactive}
        onChange={(e) => setTexte(e.target.value)}
        onBlur={valider}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            valider();
          }
        }}
        className={`${champ} disabled:opacity-50`}
      />
    </div>
  );
}

interface Vue {
  s: number; // pixels par cm
  tx: number;
  ty: number;
}

type Geste =
  | { type: "point"; index: number; depart: Pt; origine: PointDessin; deplace: boolean }
  | { type: "vue"; depart: Pt; vue: Vue; deplace: boolean }
  | { type: "pince"; distance: number; centre: Pt; vue: Vue };

export default function EditeurDessin({ nomPiece, unite, initial, largeurCm, hauteurCm, onTerminer, onAnnuler }: Props) {
  // ----- Forme de départ (pièce sans dessin) -----
  const [depart, setDepart] = useState(!initial);
  const [forme, setForme] = useState<FormeDepart>("rectangle");
  const [symetrique, setSymetrique] = useState(false);
  const [dimsDepart, setDimsDepart] = useState({
    l: largeurCm && largeurCm > 0 ? largeurCm : 20,
    h: hauteurCm && hauteurCm > 0 ? hauteurCm : 20,
    r: 2,
  });

  // ----- Dessin et historique -----
  const [{ historique, position }, setEtat] = useState<{ historique: DessinPiece[]; position: number }>({
    historique: initial ? [initial] : [],
    position: 0,
  });
  const dessin: DessinPiece | undefined = historique[position];
  // Dessin en cours de glissement : affiché sans entrer dans l'historique.
  const [apercu, setApercuEtat] = useState<DessinPiece | null>(null);
  const apercuRef = useRef<DessinPiece | null>(null);
  const setApercu = (d: DessinPiece | null) => {
    apercuRef.current = d;
    setApercuEtat(d);
  };
  const affiche = apercu ?? dessin;

  // Le formulaire derrière ne doit pas défiler pendant qu'on dessine.
  useEffect(() => {
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = avant;
    };
  }, []);

  const [selection, setSelection] = useState<number | null>(null);
  const [pasIndex, setPasIndex] = useState(1);
  const pas = unite === "po" ? PAS_PO[pasIndex] * 2.54 : PAS_CM[pasIndex];

  const appliquer = (nouveau: DessinPiece) => {
    setEtat((e) => {
      const liste = [...e.historique.slice(0, e.position + 1), nouveau].slice(-100);
      return { historique: liste, position: liste.length - 1 };
    });
    setApercu(null);
  };

  const annulerGeste = () => {
    setEtat((e) => ({ ...e, position: Math.max(0, e.position - 1) }));
    setSelection(null);
  };
  const refaire = () => {
    setEtat((e) => ({ ...e, position: Math.min(e.historique.length - 1, e.position + 1) }));
    setSelection(null);
  };

  const commencer = () => {
    const l = dimsDepart.l;
    const h = dimsDepart.h;
    if (!(l > 0) || !(h > 0)) return;
    const nouveau: DessinPiece = {
      points: formeDeDepart(forme, l, h, dimsDepart.r, symetrique),
      symetrique,
      surLePli: false,
      margeCm: dessin?.margeCm ?? 0,
      droitFil: dessin?.droitFil ?? "vertical",
    };
    appliquer(nouveau);
    setSelection(null);
    setDepart(false);
    besoinAjuster.current = true;
  };

  // ----- Vue (zoom et déplacement) -----
  const zone = useRef<HTMLDivElement>(null);
  const [taille, setTaille] = useState({ w: 0, h: 0 });
  const [vue, setVue] = useState<Vue>({ s: 10, tx: 40, ty: 40 });
  const besoinAjuster = useRef(true);

  useEffect(() => {
    const el = zone.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTaille({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [depart]);

  const geo = useMemo(() => (affiche ? geometrie(affiche) : null), [affiche]);

  const ajuster = useCallback(() => {
    if (!geo || taille.w === 0) return;
    const b = geo.boite;
    const marge = 32;
    const w = Math.max(1, b.maxX - b.minX);
    const h = Math.max(1, b.maxY - b.minY);
    const s = Math.min((taille.w - 2 * marge) / w, (taille.h - 2 * marge) / h, 80);
    setVue({ s, tx: (taille.w - w * s) / 2 - b.minX * s, ty: (taille.h - h * s) / 2 - b.minY * s });
  }, [geo, taille]);

  useEffect(() => {
    if (besoinAjuster.current && geo && taille.w > 0) {
      besoinAjuster.current = false;
      ajuster();
    }
  }, [geo, taille, ajuster]);

  const zoomer = (facteur: number, centre: Pt = { x: taille.w / 2, y: taille.h / 2 }) =>
    setVue((v) => {
      const s = Math.min(200, Math.max(0.5, v.s * facteur));
      const k = s / v.s;
      return { s, tx: centre.x - (centre.x - v.tx) * k, ty: centre.y - (centre.y - v.ty) * k };
    });

  // ----- Modifications -----
  const aimanter = (v: number) => arrondir(Math.round(v / pas) * pas, 4);
  const estSurAxe = (d: DessinPiece, i: number) => d.symetrique && (i === 0 || i === d.points.length - 1);

  const avecPoint = (d: DessinPiece, i: number, modif: Partial<PointDessin>): DessinPiece => {
    const points = d.points.map((p, k) => {
      if (k !== i) return p;
      const n = { ...p, ...modif };
      if (d.symetrique) n.x = estSurAxe(d, k) ? 0 : Math.max(0, n.x);
      n.x = arrondir(n.x, 4);
      n.y = arrondir(n.y, 4);
      return n;
    });
    return { ...d, points };
  };

  const modifierPoint = (i: number, modif: Partial<PointDessin>) => dessin && appliquer(avecPoint(dessin, i, modif));

  const changerType = (i: number, type: "pointe" | "arrondi" | "rayon") => {
    if (!dessin) return;
    const p = dessin.points[i];
    const rayon = p.rayonCm ?? (unite === "po" ? 2.54 / 2 : 1);
    const { type: _ancien, rayonCm: _r, ...reste } = p;
    void _ancien;
    void _r;
    const nouveau: PointDessin = type === "pointe" ? reste : type === "arrondi" ? { ...reste, type } : { ...reste, type, rayonCm: rayon };
    appliquer({ ...dessin, points: dessin.points.map((q, k) => (k === i ? nouveau : q)) });
  };

  const supprimerPoint = (i: number) => {
    if (!dessin || estSurAxe(dessin, i) || dessin.points.length <= 3) return;
    appliquer({ ...dessin, points: dessin.points.filter((_, k) => k !== i) });
    setSelection(null);
  };

  // Les « + » entre deux points voisins de la partie modifiable.
  const milieux = useMemo(() => {
    if (!affiche) return [] as { apres: number; p: Pt }[];
    const pts = affiche.points;
    const n = pts.length;
    const paires = affiche.symetrique ? n - 1 : n;
    const liste: { apres: number; p: Pt }[] = [];
    for (let i = 0; i < paires; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      liste.push({ apres: i, p: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } });
    }
    return liste;
  }, [affiche]);

  // ----- Gestes -----
  const svg = useRef<SVGSVGElement>(null);
  const pointeurs = useRef(new Map<number, Pt>());
  const geste = useRef<Geste | null>(null);
  const [coordonnees, setCoordonnees] = useState<Pt | null>(null);

  const ecran = (e: React.PointerEvent): Pt => {
    const r = svg.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const monde = (p: Pt, v: Vue = vue): Pt => ({ x: (p.x - v.tx) / v.s, y: (p.y - v.ty) / v.s });

  const debutGeste = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dessin) return;
    const p = ecran(e);
    svg.current?.setPointerCapture(e.pointerId);
    pointeurs.current.set(e.pointerId, p);

    if (pointeurs.current.size === 2) {
      const [a, b] = Array.from(pointeurs.current.values());
      setApercu(null);
      setCoordonnees(null);
      geste.current = {
        type: "pince",
        distance: Math.hypot(a.x - b.x, a.y - b.y),
        centre: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        vue,
      };
      return;
    }
    if (pointeurs.current.size > 2) return;

    const cible = (e.target as Element).closest("[data-point],[data-milieu]");
    if (cible?.hasAttribute("data-point")) {
      const index = Number(cible.getAttribute("data-point"));
      setSelection(index);
      geste.current = { type: "point", index, depart: p, origine: dessin.points[index], deplace: false };
    } else if (cible?.hasAttribute("data-milieu") && dessin.points.length < LIMITE_POINTS) {
      // Ajoute un point au milieu du côté, puis le laisse glisser.
      const apres = Number(cible.getAttribute("data-milieu"));
      const a = dessin.points[apres];
      const b = dessin.points[(apres + 1) % dessin.points.length];
      const nouveau: PointDessin = {
        x: arrondir((a.x + b.x) / 2, 4),
        y: arrondir((a.y + b.y) / 2, 4),
        ...(a.type === "arrondi" || b.type === "arrondi" ? { type: "arrondi" as const } : {}),
      };
      const points = [...dessin.points.slice(0, apres + 1), nouveau, ...dessin.points.slice(apres + 1)];
      const d = { ...dessin, points };
      appliquer(d);
      setSelection(apres + 1);
      geste.current = { type: "point", index: apres + 1, depart: p, origine: nouveau, deplace: false };
    } else {
      geste.current = { type: "vue", depart: p, vue, deplace: false };
    }
  };

  const mouvement = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pointeurs.current.has(e.pointerId)) return;
    const p = ecran(e);
    pointeurs.current.set(e.pointerId, p);
    const g = geste.current;
    if (!g || !dessin) return;

    if (g.type === "pince") {
      const [a, b] = Array.from(pointeurs.current.values());
      if (!a || !b) return;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const centre = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const s = Math.min(200, Math.max(0.5, g.vue.s * (distance / g.distance)));
      const k = s / g.vue.s;
      setVue({
        s,
        tx: centre.x - (g.centre.x - g.vue.tx) * k,
        ty: centre.y - (g.centre.y - g.vue.ty) * k,
      });
      return;
    }

    const dx = p.x - g.depart.x;
    const dy = p.y - g.depart.y;
    if (!g.deplace && Math.hypot(dx, dy) < 6) return;
    g.deplace = true;

    if (g.type === "vue") {
      setVue({ ...g.vue, tx: g.vue.tx + dx, ty: g.vue.ty + dy });
    } else {
      const x = aimanter(g.origine.x + dx / vue.s);
      const y = aimanter(g.origine.y + dy / vue.s);
      const d = avecPoint(dessin, g.index, { x, y });
      setApercu(d);
      setCoordonnees(d.points[g.index]);
    }
  };

  const finGeste = (e: React.PointerEvent<SVGSVGElement>) => {
    pointeurs.current.delete(e.pointerId);
    const g = geste.current;
    if (pointeurs.current.size > 0) {
      // Fin d'un pincement : le doigt restant reprend le déplacement de la vue.
      if (g?.type === "pince") {
        const reste = Array.from(pointeurs.current.values())[0];
        geste.current = { type: "vue", depart: reste, vue, deplace: true };
      }
      return;
    }
    geste.current = null;
    setCoordonnees(null);
    if (g?.type === "point" && g.deplace && apercuRef.current) appliquer(apercuRef.current);
    else if (g?.type === "vue" && !g.deplace) setSelection(null);
    setApercu(null);
  };

  const molette = (e: React.WheelEvent<SVGSVGElement>) => {
    const r = svg.current!.getBoundingClientRect();
    zoomer(e.deltaY < 0 ? 1.15 : 1 / 1.15, { x: e.clientX - r.left, y: e.clientY - r.top });
  };

  // ----- Grille -----
  const grille = useMemo(() => {
    if (taille.w === 0) return { fines: "", fortes: "" };
    const unitePx = unite === "po" ? 2.54 : 1;
    // Lignes fines tous les 1 cm (ou 1 po), espacées d'au moins 8 px.
    let fin = unitePx;
    while (fin * vue.s < 8) fin *= 5;
    const fort = fin * 5;
    const debut = monde({ x: 0, y: 0 });
    const fin2 = monde({ x: taille.w, y: taille.h });
    const traits = (pasG: number) => {
      const morceaux: string[] = [];
      for (let x = Math.floor(debut.x / pasG) * pasG; x <= fin2.x; x += pasG) morceaux.push(`M${x} ${debut.y}V${fin2.y}`);
      for (let y = Math.floor(debut.y / pasG) * pasG; y <= fin2.y; y += pasG) morceaux.push(`M${debut.x} ${y}H${fin2.x}`);
      return morceaux.join("");
    };
    return { fines: traits(fin), fortes: traits(fort) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vue, taille, unite]);

  // ===================================================================
  // Écran de départ : choix de la forme
  // ===================================================================
  if (depart) {
    const champDim = (cle: "l" | "h" | "r", libelle: string) => (
      <ChampMesure
        id={`depart-${cle}`}
        libelle={libelle}
        valeurCm={dimsDepart[cle]}
        unite={unite}
        onValider={(cm) => setDimsDepart((d) => ({ ...d, [cle]: cm }))}
      />
    );
    return (
      <div role="dialog" aria-modal="true" aria-label={`Dessin de la pièce ${nomPiece}`} className="fixed inset-0 z-50 flex flex-col bg-fond font-corps text-encre">
        <header className="flex items-center gap-2 border-b border-encre/10 bg-surface px-4 py-3">
          <button type="button" onClick={dessin ? () => setDepart(false) : onAnnuler} className="text-base text-framboise">
            {dessin ? "Retour" : "Annuler"}
          </button>
          <h2 className="min-w-0 flex-1 truncate text-center font-titre text-lg">{nomPiece}</h2>
          <span className="w-16" />
        </header>
        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-md px-4 py-6">
            <h3 className="mb-4 font-titre text-lg">Commencer avec une forme</h3>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Forme de départ">
              {([
                ["rectangle", "Rectangle", "M4 6H36V34H4Z"],
                ["arrondi", "Coins arrondis", "M10 6H30Q36 6 36 12V28Q36 34 30 34H10Q4 34 4 28V12Q4 6 10 6Z"],
                ["ovale", "Ovale", "M20 6C29 6 36 12 36 20C36 28 29 34 20 34C11 34 4 28 4 20C4 12 11 6 20 6Z"],
              ] as const).map(([v, libelle, d]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={forme === v}
                  onClick={() => setForme(v)}
                  className={`flex flex-col items-center gap-2 rounded border px-2 py-3 text-sm ${forme === v ? boutonActif : "border-encre/25 bg-surface"}`}
                >
                  <svg viewBox="0 0 40 40" className="h-10 w-10" aria-hidden="true">
                    <path d={d} fill="none" stroke="currentColor" strokeWidth="2" />
                  </svg>
                  {libelle}
                </button>
              ))}
            </div>

            <div className="mt-6 grid grid-cols-2 gap-4">
              {champDim("l", "Largeur")}
              {champDim("h", "Hauteur")}
              {forme === "arrondi" && champDim("r", "Rayon des coins")}
            </div>

            <label className="mt-6 flex cursor-pointer gap-4">
              <input type="checkbox" checked={symetrique} onChange={(e) => setSymetrique(e.target.checked)} className="mt-1 h-5 w-5 flex-none accent-lichen" />
              <span>
                Pièce symétrique
                <span className="block text-sm text-encre/70">
                  Vous dessinez la moitié droite, l&apos;autre suit en miroir. Idéal pour une serviette, un devant, une pièce à couper au pli.
                </span>
              </span>
            </label>

            {dessin && <p className="mt-6 text-sm text-encre/70">Le dessin actuel sera remplacé. « Annuler » dans l&apos;éditeur le ramène.</p>}

            <button type="button" onClick={commencer} className="mt-6 w-full rounded bg-safran py-3 font-titre text-base text-encre">
              Dessiner
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!affiche || !geo) return null;

  // ===================================================================
  // Éditeur
  // ===================================================================
  const complets = pointsComplets(affiche);
  const nbModifiables = affiche.points.length;
  const pointSel = selection !== null && selection < nbModifiables ? affiche.points[selection] : null;
  const dims = dimensionsDessin(affiche);
  const marges = unite === "po" ? MARGES_PO.map((m) => m * 2.54) : MARGES_CM;
  const rayonPoignee = 14; // zone de toucher, en pixels
  const px = 1 / vue.s; // un pixel, en cm

  // Longueurs des côtés autour du point choisi (en ligne droite).
  const cotes = (() => {
    if (selection === null || !pointSel) return null;
    const pts = affiche.points;
    const n = pts.length;
    const prec = affiche.symetrique && selection === 0 ? null : pts[(selection - 1 + n) % n];
    const suiv = affiche.symetrique && selection === n - 1 ? null : pts[(selection + 1) % n];
    const d = (a: PointDessin | null) => (a ? Math.hypot(a.x - pointSel.x, a.y - pointSel.y) : null);
    return { prec: d(prec), suiv: d(suiv) };
  })();

  return (
    <div role="dialog" aria-modal="true" aria-label={`Dessin de la pièce ${nomPiece}`} className="fixed inset-0 z-50 flex flex-col bg-fond font-corps text-encre">
      <header className="flex items-center gap-2 border-b border-encre/10 bg-surface px-4 py-3">
        <button type="button" onClick={onAnnuler} className="text-base text-framboise">
          Annuler
        </button>
        <h2 className="min-w-0 flex-1 truncate text-center font-titre text-lg">{nomPiece}</h2>
        <button type="button" onClick={() => onTerminer(affiche)} className="rounded bg-safran px-4 py-2 font-titre text-base text-encre">
          Terminé
        </button>
      </header>

      {/* Zone de dessin */}
      <div ref={zone} className="relative min-h-0 flex-1 overflow-hidden bg-surface">
        <svg
          ref={svg}
          width={taille.w}
          height={taille.h}
          className="absolute inset-0 touch-none select-none"
          onPointerDown={debutGeste}
          onPointerMove={mouvement}
          onPointerUp={finGeste}
          onPointerCancel={finGeste}
          onWheel={molette}
          role="img"
          aria-label={`Dessin de la pièce ${nomPiece}, ${mesure(dims.largeurCm, unite)} sur ${mesure(dims.hauteurCm, unite)} ${unite}`}
        >
          <g transform={`translate(${vue.tx} ${vue.ty}) scale(${vue.s})`}>
            <path d={grille.fines} stroke="#2E1A24" strokeOpacity="0.06" strokeWidth={px} fill="none" />
            <path d={grille.fortes} stroke="#2E1A24" strokeOpacity="0.14" strokeWidth={px} fill="none" />

            {affiche.symetrique && (
              <line
                x1={0}
                x2={0}
                y1={geo.boite.minY - 2}
                y2={geo.boite.maxY + 2}
                stroke="#6E7F58"
                strokeWidth={2 * px}
                strokeDasharray={`${10 * px} ${4 * px} ${2 * px} ${4 * px}`}
              />
            )}

            {/* Ligne de coupe, ligne de couture */}
            <path d={cheminSvg(geo.coupe)} fill="#F4EFF2" stroke="#2E1A24" strokeWidth={2 * px} strokeLinejoin="round" />
            {affiche.margeCm > 0 && (
              <path d={cheminSvg(geo.contour)} fill="none" stroke="#2E1A24" strokeWidth={1.5 * px} strokeDasharray={`${6 * px} ${4 * px}`} />
            )}
            {geo.crans.map((c, i) => (
              <line key={i} x1={c.a.x} y1={c.a.y} x2={c.b.x} y2={c.b.y} stroke="#2E1A24" strokeWidth={2 * px} />
            ))}

            {/* Points du reflet : repères seulement */}
            {affiche.symetrique &&
              complets.slice(nbModifiables).map((p, i) => (
                <circle key={`r${i}`} cx={p.x} cy={p.y} r={3 * px} fill="#2E1A24" fillOpacity="0.25" />
              ))}

            {/* Ajout de points */}
            {milieux.map((m) => (
              <g key={`m${m.apres}`} data-milieu={m.apres} className="cursor-copy">
                <circle cx={m.p.x} cy={m.p.y} r={rayonPoignee * px} fill="transparent" />
                <circle cx={m.p.x} cy={m.p.y} r={6 * px} fill="#FBF9FA" stroke="#6E7F58" strokeWidth={1.5 * px} />
                <path
                  d={`M${m.p.x - 3 * px} ${m.p.y}H${m.p.x + 3 * px}M${m.p.x} ${m.p.y - 3 * px}V${m.p.y + 3 * px}`}
                  stroke="#6E7F58"
                  strokeWidth={1.5 * px}
                />
              </g>
            ))}

            {/* Points modifiables */}
            {affiche.points.map((p, i) => {
              const choisi = selection === i;
              const taillePt = choisi ? 8 : 6;
              return (
                <g key={`p${i}`} data-point={i} className="cursor-move">
                  <circle cx={p.x} cy={p.y} r={rayonPoignee * px} fill="transparent" />
                  {p.type === "arrondi" ? (
                    <circle cx={p.x} cy={p.y} r={taillePt * px} fill={choisi ? "#A93F5B" : "#FBF9FA"} stroke="#A93F5B" strokeWidth={2 * px} />
                  ) : (
                    <rect
                      x={p.x - taillePt * px}
                      y={p.y - taillePt * px}
                      width={2 * taillePt * px}
                      height={2 * taillePt * px}
                      rx={p.type === "rayon" ? 4 * px : 0}
                      fill={choisi ? "#A93F5B" : "#FBF9FA"}
                      stroke="#A93F5B"
                      strokeWidth={2 * px}
                    />
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Mesures et coordonnées */}
        <p className="pointer-events-none absolute left-2 top-2 rounded bg-surface/90 px-2 py-1 text-sm">
          {coordonnees
            ? `x ${mesure(coordonnees.x, unite)} · y ${mesure(coordonnees.y, unite)} ${unite}`
            : `${mesure(dims.largeurCm, unite)} × ${mesure(dims.hauteurCm, unite)} ${unite}${affiche.margeCm > 0 ? ", marge comprise" : ""}`}
        </p>

        {/* Zoom et historique */}
        <div className="absolute right-2 top-2 flex flex-col gap-2">
          <button type="button" onClick={() => zoomer(1.4)} aria-label="Zoomer" className={`${bouton} h-10 w-10 px-0`}>
            <Plus className="h-5 w-5" />
          </button>
          <button type="button" onClick={() => zoomer(1 / 1.4)} aria-label="Dézoomer" className={`${bouton} h-10 w-10 px-0`}>
            <Minus className="h-5 w-5" />
          </button>
          <button type="button" onClick={ajuster} aria-label="Voir toute la pièce" className={`${bouton} h-10 w-10 px-0`}>
            <Maximize2 className="h-5 w-5" />
          </button>
        </div>
        <div className="absolute bottom-2 right-2 flex gap-2">
          <button type="button" onClick={annulerGeste} disabled={position === 0} aria-label="Annuler le dernier changement" className={`${bouton} h-10 w-10 px-0`}>
            <Undo2 className="h-5 w-5" />
          </button>
          <button type="button" onClick={refaire} disabled={position >= historique.length - 1} aria-label="Rétablir" className={`${bouton} h-10 w-10 px-0`}>
            <Redo2 className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Panneau du bas */}
      <div className="max-h-[45vh] overflow-y-auto border-t border-encre/10 bg-fond px-4 py-4">
        <div className="mx-auto max-w-md">
          {pointSel && selection !== null ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelection((selection - 1 + nbModifiables) % nbModifiables)}
                  aria-label="Point précédent"
                  className={`${bouton} h-10 w-10 px-0`}
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <p className="flex-1 text-center font-titre">
                  Point {selection + 1} sur {nbModifiables}
                  {estSurAxe(affiche, selection) && <span className="block text-xs font-normal text-encre/70">sur l&apos;axe de symétrie</span>}
                </p>
                <button
                  type="button"
                  onClick={() => setSelection((selection + 1) % nbModifiables)}
                  aria-label="Point suivant"
                  className={`${bouton} h-10 w-10 px-0`}
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <ChampMesure
                  id="point-x"
                  libelle="Horizontal"
                  valeurCm={pointSel.x}
                  unite={unite}
                  desactive={estSurAxe(affiche, selection)}
                  onValider={(x) => modifierPoint(selection, { x })}
                />
                <ChampMesure id="point-y" libelle="Vertical" valeurCm={pointSel.y} unite={unite} onValider={(y) => modifierPoint(selection, { y })} />
              </div>
              {cotes && (cotes.prec !== null || cotes.suiv !== null) && (
                <p className="text-sm text-encre/70">
                  Distance en ligne droite
                  {cotes.prec !== null && ` · point précédent ${mesure(cotes.prec, unite)} ${unite}`}
                  {cotes.suiv !== null && ` · point suivant ${mesure(cotes.suiv, unite)} ${unite}`}
                </p>
              )}

              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Forme du point">
                {([
                  ["pointe", "Pointe"],
                  ["arrondi", "Courbe"],
                  ["rayon", "Coin arrondi"],
                ] as const).map(([v, libelle]) => {
                  const actif = (pointSel.type ?? "pointe") === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={actif}
                      onClick={() => changerType(selection, v)}
                      className={`rounded border py-2 text-sm ${actif ? boutonActif : "border-encre/25 bg-surface"}`}
                    >
                      {libelle}
                    </button>
                  );
                })}
              </div>
              {pointSel.type === "rayon" && (
                <ChampMesure
                  id="point-rayon"
                  libelle="Rayon du coin"
                  valeurCm={pointSel.rayonCm ?? 1}
                  unite={unite}
                  onValider={(r) => r > 0 && modifierPoint(selection, { rayonCm: arrondir(r, 4) })}
                />
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => modifierPoint(selection, { cran: !pointSel.cran })}
                  aria-pressed={!!pointSel.cran}
                  className={`${bouton} flex-1 ${pointSel.cran ? boutonActif : ""}`}
                >
                  {pointSel.cran ? "Cran ici" : "Ajouter un cran"}
                </button>
                <button
                  type="button"
                  onClick={() => supprimerPoint(selection)}
                  disabled={estSurAxe(affiche, selection) || nbModifiables <= 3}
                  className={`${bouton} flex-1`}
                >
                  <Trash2 className="h-4 w-4" /> Retirer le point
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-encre/70">
                Touchez un point pour le choisir ou glissez-le. Touchez un « + » pour ajouter un point. Deux doigts pour zoomer.
              </p>

              <div>
                <span className="mb-1 block text-sm text-encre/70">Marge de couture</span>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Marge de couture">
                  {marges.map((m) => {
                    const actif = Math.abs(affiche.margeCm - m) < 1e-3;
                    return (
                      <button
                        key={m}
                        type="button"
                        role="radio"
                        aria-checked={actif}
                        onClick={() => appliquer({ ...affiche, margeCm: arrondir(m, 4) })}
                        className={`rounded border px-3 py-2 text-sm ${actif ? boutonActif : "border-encre/25 bg-surface"}`}
                      >
                        {m === 0 ? "Aucune" : unite === "po" ? `${fractionPo(arrondir(m / 2.54, 4))} po` : `${String(m).replace(".", ",")} cm`}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-xs text-encre/70">
                  {affiche.margeCm > 0 ? "Le trait dessiné est la couture (pointillé); la coupe est autour." : "Le trait dessiné est la ligne de coupe."}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="mb-1 block text-sm text-encre/70">Droit fil</span>
                  <div className="flex" role="radiogroup" aria-label="Sens du droit fil">
                    {([
                      ["vertical", "↕"],
                      ["horizontal", "↔"],
                    ] as const).map(([v, libelle]) => (
                      <button
                        key={v}
                        type="button"
                        role="radio"
                        aria-checked={affiche.droitFil === v}
                        aria-label={v === "vertical" ? "Vertical" : "Horizontal"}
                        onClick={() => appliquer({ ...affiche, droitFil: v })}
                        className={`flex-1 border py-2 text-base first:rounded-l last:rounded-r ${affiche.droitFil === v ? boutonActif : "border-encre/25 bg-surface"}`}
                      >
                        {libelle}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="mb-1 block text-sm text-encre/70">Aimant</span>
                  <div className="flex" role="radiogroup" aria-label="Pas de l'aimant">
                    {(unite === "po" ? PAS_PO : PAS_CM).map((v, i) => (
                      <button
                        key={v}
                        type="button"
                        role="radio"
                        aria-checked={pasIndex === i}
                        onClick={() => setPasIndex(i)}
                        className={`flex-1 border py-2 text-sm first:rounded-l last:rounded-r ${pasIndex === i ? boutonActif : "border-encre/25 bg-surface"}`}
                      >
                        {unite === "po" ? fractionPo(v) : String(v).replace(".", ",")}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {affiche.symetrique && (
                <label className="flex cursor-pointer gap-4">
                  <input
                    type="checkbox"
                    checked={affiche.surLePli}
                    onChange={(e) => appliquer({ ...affiche, surLePli: e.target.checked })}
                    className="mt-1 h-5 w-5 flex-none accent-lichen"
                  />
                  <span>
                    Couper au pli du tissu
                    <span className="block text-sm text-encre/70">Seule la moitié sera imprimée, l&apos;axe posé sur le pli.</span>
                  </span>
                </label>
              )}

              <button type="button" onClick={() => setDepart(true)} className={`${bouton} w-full py-3`}>
                Recommencer avec une forme
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
