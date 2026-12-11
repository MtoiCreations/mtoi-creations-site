"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Calculator, Loader2, Pencil, Printer, Trash2 } from "lucide-react";
import ApercuDessin from "@/components/admin/ApercuDessin";
import { appelAdmin } from "@/lib/adminApi";
import { quantite } from "@/lib/materiauxCalculs";
import { Patron, depuisCmMesure, dureeLisible, surfacesParTissu } from "@/lib/patronsCalculs";

// Fiche d'un patron, en lecture : c'est elle qu'on consulte à la machine.
// Les cases de la procédure servent à suivre où on en est ; elles ne sont pas
// enregistrées (on recommence à zéro à chaque produit).

export default function FichePatronPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [patron, setPatron] = useState<Patron | null>(null);
  const [produitNom, setProduitNom] = useState("");
  const [erreur, setErreur] = useState("");
  const [faites, setFaites] = useState<Set<string>>(new Set());
  const [suppression, setSuppression] = useState(false);

  useEffect(() => {
    (async () => {
      const r = await appelAdmin<Patron>(`/api/admin/patrons/${params.id}`);
      if (!r.ok) {
        if (r.nonAutorise) return router.push("/admin");
        return setErreur(r.erreur);
      }
      setPatron(r.data);
      if (r.data.produitId) {
        const produits = await appelAdmin<{ id: string; nom: string }[]>("/api/admin/produits");
        if (produits.ok) setProduitNom(produits.data.find((p) => p.id === r.data.produitId)?.nom ?? "");
      }
    })();
  }, [params.id, router]);

  const basculer = (id: string) =>
    setFaites((s) => {
      const copie = new Set(s);
      if (copie.has(id)) copie.delete(id);
      else copie.add(id);
      return copie;
    });

  const supprimer = async () => {
    if (!patron || !window.confirm(`Supprimer le patron « ${patron.nom} »? Cette action est définitive.`)) return;
    setSuppression(true);
    const r = await appelAdmin(`/api/admin/patrons/${params.id}`, { method: "DELETE" });
    if (r.ok) return router.push("/admin/patrons");
    setErreur(r.erreur);
    setSuppression(false);
  };

  const u = patron?.uniteMesure ?? "cm";
  const dim = (cm: number) => quantite(depuisCmMesure(cm, u));

  return (
    <div className="flex-1 bg-fond">
      <header className="sticky top-0 z-40 border-b border-encre/10 bg-surface">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-4">
          <Link href="/admin/patrons" aria-label="Retour aux patrons" className="-ml-2 p-2 text-encre/70">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="min-w-0 flex-1 truncate font-titre text-xl text-encre">{patron?.nom ?? "Patron"}</h1>
          {patron && (
            <>
              <Link href={`/admin/patrons/${params.id}/modifier`} aria-label="Modifier le patron" className="p-2 text-encre/70">
                <Pencil className="h-5 w-5" />
              </Link>
              <button type="button" onClick={supprimer} disabled={suppression} aria-label="Supprimer le patron" className="p-2 text-encre/70 disabled:opacity-50">
                {suppression ? <Loader2 className="h-5 w-5 animate-spin" /> : <Trash2 className="h-5 w-5" />}
              </button>
            </>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6">
        {erreur && (
          <p role="alert" className="mb-6 border border-erreur bg-erreur/10 px-4 py-2 text-sm text-erreur">
            {erreur}
          </p>
        )}
        {!patron ? (
          !erreur && (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-framboise" />
            </div>
          )
        ) : (
          <article className="text-encre">
            <p className="text-sm text-lichen">
              {patron.origine === "achete" ? "Patron acheté" : "Ma création"}
              {produitNom && ` · ${produitNom}`}
            </p>
            {patron.description && <p className="mt-2 max-w-prose leading-relaxed">{patron.description}</p>}

            <div className="mt-6 flex flex-wrap gap-2">
              <Link
                href={`/admin/calculateur?patron=${patron.id}`}
                className="inline-flex items-center gap-2 rounded bg-safran px-4 py-2 font-titre text-base text-encre"
              >
                <Calculator className="h-5 w-5" />
                Calculer le prix
              </Link>
              {patron.pieces.some((p) => p.dessin) && (
                <Link
                  href={`/admin/patrons/${patron.id}/imprimer`}
                  className="inline-flex items-center gap-2 rounded border border-encre/25 bg-surface px-4 py-2 font-titre text-base text-encre"
                >
                  <Printer className="h-5 w-5" />
                  Imprimer les pièces
                </Link>
              )}
            </div>

            {patron.photos.length > 0 && (
              <div className="-mx-4 mt-6 flex snap-x gap-2 overflow-x-auto px-4">
                {patron.photos.map((photo, i) => (
                  <a key={photo} href={photo} target="_blank" rel="noreferrer" className="flex-none snap-start">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo} alt={`Dessin ${i + 1}`} className="h-56 w-auto bg-surface object-contain" />
                  </a>
                ))}
              </div>
            )}

            {/* Pièces */}
            {patron.pieces.length > 0 && (
              <section className="mt-10">
                <h2 className="mb-4 font-titre text-lg">Pièces à couper</h2>
                <ul className="divide-y divide-dashed divide-encre/25 border-y border-dashed border-encre/25">
                  {patron.pieces.map((p) => (
                    <li key={p.id} className="flex gap-4 py-4">
                      {p.dessin && <ApercuDessin dessin={p.dessin} nom={p.nom} className="h-20 w-20 flex-none" />}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-4">
                          <span className="font-titre">
                            {p.quantite > 1 && <span className="text-framboise">{p.quantite} × </span>}
                            {p.nom}
                          </span>
                          <span className="whitespace-nowrap">
                            {dim(p.largeurCm)} × {dim(p.hauteurCm)} {u}
                          </span>
                        </div>
                        <p className="text-sm text-encre/70">
                          Tissu : {p.tissu}
                          {p.dessin?.surLePli && " · au pli"}
                          {p.dessin && p.dessin.margeCm > 0 && ` · marge de ${dim(p.dessin.margeCm)} ${u} comprise`}
                        </p>
                        {p.note && <p className="mt-1 text-sm">{p.note}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-sm text-encre/70">
                  Surface utilisée :{" "}
                  {surfacesParTissu(patron.pieces)
                    .map((s) => `${s.tissu} ${quantite(s.cm2)} cm²`)
                    .join(" · ")}
                  . Les chutes s&apos;ajouteront au calcul du prix selon la laize du tissu choisi.
                </p>
              </section>
            )}

            {/* Fournitures */}
            {patron.fournitures.length > 0 && (
              <section className="mt-10">
                <h2 className="mb-4 font-titre text-lg">Fournitures</h2>
                <ul className="space-y-2">
                  {patron.fournitures.map((f) => (
                    <li key={f.id} className="flex justify-between gap-4">
                      <span>{f.nom}</span>
                      <span className="whitespace-nowrap text-encre/70">
                        {quantite(f.quantite)} {f.unite}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Temps */}
            {(patron.tempsUnitaireMin !== undefined || patron.tempsLotMin !== undefined) && (
              <section className="mt-10">
                <h2 className="mb-4 font-titre text-lg">Temps de fabrication</h2>
                {patron.tempsUnitaireMin !== undefined && <p>{dureeLisible(patron.tempsUnitaireMin)} pour en faire une</p>}
                {patron.tempsLotMin !== undefined && patron.tailleLot !== undefined && (
                  <p>
                    {dureeLisible(patron.tempsLotMin)} chacune quand j&apos;en fais {patron.tailleLot}
                  </p>
                )}
              </section>
            )}

            {/* Procédure */}
            {patron.etapes.length > 0 && (
              <section className="mt-10">
                <div className="mb-4 flex items-baseline justify-between gap-4">
                  <h2 className="font-titre text-lg">Procédure de montage</h2>
                  {faites.size > 0 && (
                    <button type="button" onClick={() => setFaites(new Set())} className="text-sm text-framboise underline">
                      Recommencer
                    </button>
                  )}
                </div>
                <ol className="space-y-2">
                  {patron.etapes.map((e, i) => {
                    const faite = faites.has(e.id);
                    return (
                      <li key={e.id}>
                        <label className="flex cursor-pointer gap-4 py-2">
                          <input
                            type="checkbox"
                            checked={faite}
                            onChange={() => basculer(e.id)}
                            className="mt-1 h-5 w-5 flex-none accent-lichen"
                          />
                          <span className={`whitespace-pre-line leading-relaxed ${faite ? "text-encre/50 line-through" : ""}`}>
                            <span className="font-titre">{i + 1}. </span>
                            {e.texte}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}

            {patron.notes && (
              <section className="mt-10 border-l-4 border-safran bg-surface px-4 py-4">
                <h2 className="mb-2 font-titre text-lg">Notes et trucs</h2>
                <p className="whitespace-pre-line leading-relaxed">{patron.notes}</p>
              </section>
            )}
          </article>
        )}
      </main>
    </div>
  );
}
