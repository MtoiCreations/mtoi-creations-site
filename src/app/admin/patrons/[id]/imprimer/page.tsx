"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, Loader2, Printer } from "lucide-react";
import { appelAdmin } from "@/lib/adminApi";
import { arrondir } from "@/lib/materiauxCalculs";
import { Patron, PiecePatron } from "@/lib/patronsCalculs";
import { DessinPiece, geometrieImprimee, marquagesSvg, svgTailleReelle } from "@/lib/dessinPatron";

// Impression des pièces dessinées à taille réelle, sur des feuilles Lettre.
// Une pièce plus grande qu'une feuille est découpée en tuiles (A1, A2, B1...)
// à assembler bord à bord. La première feuille porte un carré témoin de 5 cm :
// s'il ne mesure pas 5 cm, l'impression a été mise à l'échelle.

// Feuille Lettre 21,59 × 27,94 cm, marges de 1 cm.
const MARGE_PAGE = 1;
const ZONE_L = 21.59 - 2 * MARGE_PAGE;
const ZONE_H = 27.94 - 2 * MARGE_PAGE;
const AIR = 1; // espace autour de la pièce, en cm

type PieceDessinee = PiecePatron & { dessin: DessinPiece };

function margeLisible(cm: number, unite: Patron["uniteMesure"]) {
  return unite === "po" ? `${String(arrondir(cm / 2.54, 3)).replace(".", ",")} po` : `${String(arrondir(cm, 2)).replace(".", ",")} cm`;
}

function decouper(piece: PieceDessinee, unite: Patron["uniteMesure"]) {
  const imp = geometrieImprimee(piece.dessin);
  const b = imp.boite;
  const x0 = b.minX - AIR;
  const y0 = b.minY - AIR;
  const largeur = b.maxX - b.minX + 2 * AIR;
  const hauteur = b.maxY - b.minY + 2 * AIR;
  const colonnes = Math.max(1, Math.ceil(largeur / ZONE_L - 1e-9));
  const rangees = Math.max(1, Math.ceil(hauteur / ZONE_H - 1e-9));
  const corps = marquagesSvg(piece.dessin, {
    nom: piece.nom,
    quantite: piece.quantite,
    tissu: piece.tissu,
    margeLisible: margeLisible(piece.dessin.margeCm, unite),
    etiquettes: true,
    auPli: imp.auPli,
    epaisseur: 0.03,
  });
  const tuiles: { nom: string; x: number; y: number; col: number; rang: number }[] = [];
  for (let r = 0; r < rangees; r++) {
    for (let c = 0; c < colonnes; c++) {
      tuiles.push({ nom: `${String.fromCharCode(65 + r)}${c + 1}`, x: x0 + c * ZONE_L, y: y0 + r * ZONE_H, col: c, rang: r });
    }
  }
  return { piece, corps, x0, y0, largeur, hauteur, colonnes, rangees, tuiles };
}

export default function ImprimerPatronPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [patron, setPatron] = useState<Patron | null>(null);
  const [erreur, setErreur] = useState("");
  const [choisies, setChoisies] = useState<Set<string>>(new Set());

  useEffect(() => {
    (async () => {
      const r = await appelAdmin<Patron>(`/api/admin/patrons/${params.id}`);
      if (!r.ok) {
        if (r.nonAutorise) return router.push("/admin");
        return setErreur(r.erreur);
      }
      setPatron(r.data);
      setChoisies(new Set(r.data.pieces.filter((p) => p.dessin).map((p) => p.id)));
    })();
  }, [params.id, router]);

  const dessinees = useMemo(
    () => (patron?.pieces.filter((p): p is PieceDessinee => !!p.dessin) ?? []),
    [patron]
  );
  const feuilles = useMemo(
    () => (patron ? dessinees.filter((p) => choisies.has(p.id)).map((p) => decouper(p, patron.uniteMesure)) : []),
    [dessinees, choisies, patron]
  );
  const totalPages = 1 + feuilles.reduce((n, f) => n + f.tuiles.length, 0);

  const basculer = (id: string) =>
    setChoisies((s) => {
      const copie = new Set(s);
      if (copie.has(id)) copie.delete(id);
      else copie.add(id);
      return copie;
    });

  const telecharger = (p: PieceDessinee) => {
    if (!patron) return;
    const svg = svgTailleReelle(p.dessin, {
      nom: p.nom,
      quantite: p.quantite,
      tissu: p.tissu,
      margeLisible: margeLisible(p.dessin.margeCm, patron.uniteMesure),
    });
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${patron.nom} - ${p.nom}.svg`.replace(/[\\/:*?"<>|]/g, "-");
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  let numero = 1;

  return (
    <div className="flex-1 bg-fond print:bg-white">
      {/* Les feuilles sont dessinées en cm : à l'écran, on les réduit à la largeur disponible. */}
      <style>{`
        @page { size: letter portrait; margin: ${MARGE_PAGE}cm; }
        @media screen { .feuille svg { width: 100%; height: auto; } }
        @media print {
          html, body { background: #fff !important; }
          .feuille { break-after: page; page-break-after: always; box-shadow: none !important; margin: 0 !important; }
          .feuille:last-child { break-after: auto; page-break-after: auto; }
        }
      `}</style>

      <header className="sticky top-0 z-40 border-b border-encre/10 bg-surface print:hidden">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-4">
          <Link href={`/admin/patrons/${params.id}`} aria-label="Retour au patron" className="-ml-2 p-2 text-encre/70">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="min-w-0 flex-1 truncate font-titre text-xl text-encre">Imprimer à taille réelle</h1>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6 text-encre print:max-w-none print:p-0">
        {erreur && (
          <p role="alert" className="mb-6 border border-erreur bg-erreur/10 px-4 py-2 text-sm text-erreur print:hidden">
            {erreur}
          </p>
        )}
        {!patron ? (
          !erreur && (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-framboise" />
            </div>
          )
        ) : dessinees.length === 0 ? (
          <p className="print:hidden">
            Aucune pièce de ce patron n&apos;est dessinée.{" "}
            <Link href={`/admin/patrons/${params.id}/modifier`} className="text-framboise underline">
              Dessiner une pièce
            </Link>
          </p>
        ) : (
          <>
            <section className="print:hidden">
              <h2 className="mb-4 font-titre text-lg">Pièces à imprimer</h2>
              <ul className="space-y-2">
                {dessinees.map((p) => {
                  const f = feuilles.find((x) => x.piece.id === p.id);
                  return (
                    <li key={p.id} className="flex items-center gap-4">
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-4 py-2">
                        <input type="checkbox" checked={choisies.has(p.id)} onChange={() => basculer(p.id)} className="h-5 w-5 flex-none accent-lichen" />
                        <span className="min-w-0 flex-1">
                          {p.nom}
                          {f && (
                            <span className="block text-sm text-encre/70">
                              {f.tuiles.length} {f.tuiles.length > 1 ? "feuilles" : "feuille"}
                            </span>
                          )}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => telecharger(p)}
                        aria-label={`Télécharger ${p.nom} en SVG`}
                        className="flex items-center gap-2 rounded border border-encre/25 bg-surface px-3 py-2 text-sm"
                      >
                        <Download className="h-4 w-4" /> SVG
                      </button>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-6 border-l-4 border-safran bg-surface px-4 py-4 text-sm leading-relaxed">
                <p>
                  Dans la fenêtre d&apos;impression, choisissez l&apos;échelle <strong>100 %</strong> (ou « Taille réelle »), jamais
                  « Ajuster à la page ». Mesurez ensuite le carré témoin de la première feuille : il doit faire exactement 5 cm.
                </p>
                <p className="mt-2">
                  Pour une grande pièce, coupez chaque feuille sur son cadre, puis collez-les bord à bord en suivant les lettres
                  (A1, A2...) et les repères au milieu des côtés.
                </p>
              </div>

              <button
                type="button"
                onClick={() => window.print()}
                disabled={feuilles.length === 0}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded bg-safran py-3 font-titre text-base text-encre disabled:opacity-60"
              >
                <Printer className="h-5 w-5" />
                Imprimer {totalPages} {totalPages > 1 ? "feuilles" : "feuille"}
              </button>

              <h2 className="mb-4 mt-10 font-titre text-lg">Aperçu</h2>
            </section>

            {feuilles.length > 0 && (
              <div className="space-y-6 print:space-y-0">
                {/* Page de garde : carré témoin et plan d'assemblage */}
                <div className="feuille bg-white p-6 shadow print:p-0" style={{ minHeight: "auto" }}>
                  <h2 className="font-titre text-xl">{patron.nom}</h2>
                  <p className="text-sm">Feuille 1 sur {totalPages} · imprimer à 100 %</p>
                  <div className="mt-6 flex items-end gap-6">
                    <div style={{ width: "5cm", height: "5cm" }} className="flex flex-none items-center justify-center border-2 border-black text-sm">
                      5 cm
                    </div>
                    <p className="text-sm">Ce carré doit mesurer exactement 5 cm de côté. Sinon, réimprimez à l&apos;échelle 100 %.</p>
                  </div>
                  <h3 className="mb-2 mt-6 font-titre">Plan d&apos;assemblage</h3>
                  <div className="flex flex-wrap gap-6">
                    {feuilles.map((f) => {
                      const echelle = 5 / Math.max(f.colonnes * ZONE_L, f.rangees * ZONE_H);
                      return (
                        <figure key={f.piece.id} className="text-sm">
                          <svg
                            viewBox={`${f.x0} ${f.y0} ${f.colonnes * ZONE_L} ${f.rangees * ZONE_H}`}
                            style={{ width: `${f.colonnes * ZONE_L * echelle}cm`, height: `${f.rangees * ZONE_H * echelle}cm` }}
                          >
                            <g dangerouslySetInnerHTML={{ __html: marquagesSvg(f.piece.dessin, { nom: f.piece.nom, quantite: 1, tissu: "", etiquettes: false, auPli: f.piece.dessin.symetrique && f.piece.dessin.surLePli, epaisseur: 0.03 / echelle }) }} />
                            {f.tuiles.map((t) => (
                              <g key={t.nom}>
                                <rect x={t.x} y={t.y} width={ZONE_L} height={ZONE_H} fill="none" stroke="#6E7F58" strokeWidth={0.02 / echelle} />
                                <text x={t.x + ZONE_L / 2} y={t.y + ZONE_H / 2} fontSize={0.35 / echelle} textAnchor="middle" fill="#6E7F58">
                                  {t.nom}
                                </text>
                              </g>
                            ))}
                          </svg>
                          <figcaption className="mt-1">
                            {f.piece.nom} · {f.tuiles.length} {f.tuiles.length > 1 ? "feuilles" : "feuille"}
                          </figcaption>
                        </figure>
                      );
                    })}
                  </div>
                </div>

                {feuilles.map((f) =>
                  f.tuiles.map((t) => {
                    numero += 1;
                    const multi = f.tuiles.length > 1;
                    const voisin = (dc: number, dr: number) => {
                      const c = t.col + dc;
                      const r = t.rang + dr;
                      return c >= 0 && r >= 0 && c < f.colonnes && r < f.rangees ? `${String.fromCharCode(65 + r)}${c + 1}` : null;
                    };
                    const reperes = [
                      { v: voisin(0, -1), x: t.x + ZONE_L / 2, y: t.y + 0.5 },
                      { v: voisin(0, 1), x: t.x + ZONE_L / 2, y: t.y + ZONE_H - 0.3 },
                      { v: voisin(-1, 0), x: t.x + 0.5, y: t.y + ZONE_H / 2 },
                      { v: voisin(1, 0), x: t.x + ZONE_L - 0.5, y: t.y + ZONE_H / 2 },
                    ];
                    return (
                      <div key={`${f.piece.id}-${t.nom}`} className="feuille bg-white shadow">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width={`${ZONE_L}cm`}
                          height={`${ZONE_H}cm`}
                          viewBox={`${t.x} ${t.y} ${ZONE_L} ${ZONE_H}`}
                          role="img"
                          aria-label={`${f.piece.nom}, feuille ${t.nom}`}
                        >
                          <g dangerouslySetInnerHTML={{ __html: f.corps }} />
                          {multi && (
                            <>
                              <rect x={t.x} y={t.y} width={ZONE_L} height={ZONE_H} fill="none" stroke="#6E7F58" strokeWidth={0.02} strokeDasharray="0.3 0.2" />
                              {reperes.map(
                                (r) =>
                                  r.v && (
                                    <text key={r.v} x={r.x} y={r.y} fontSize={0.35} textAnchor="middle" fill="#6E7F58" fontFamily="sans-serif">
                                      ◆ {r.v}
                                    </text>
                                  )
                              )}
                            </>
                          )}
                          <text x={t.x + 0.3} y={t.y + ZONE_H - 0.3} fontSize={0.3} fill="#2E1A24" fontFamily="sans-serif">
                            {patron.nom} · {f.piece.nom}
                            {multi ? ` · ${t.nom}` : ""} · feuille {numero} sur {totalPages}
                          </text>
                        </svg>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
