"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Calculator, Loader2, Minus, Plus, Scissors } from "lucide-react";
import SchemaPlacement from "@/components/admin/SchemaPlacement";
import { appelAdmin } from "@/lib/adminApi";
import { Materiau, argent, coutsTissu, longueurLisible } from "@/lib/materiauxCalculs";
import { Patron, dureeLisible } from "@/lib/patronsCalculs";
import { calculerPrixDeRevient, emplacementsDuPatron, fournitureProbable } from "@/lib/prixCalculs";

// Calculateur de prix de revient : un patron, un tissu par emplacement, une
// quantité fabriquée à la fois. Tout est calculé dans la page, à chaque choix.

interface ProduitListe {
  id: string;
  nom: string;
  prix: number;
}

interface ChoixEmplacement {
  materiauId: string;
  rotationPermise: boolean;
}

const champ =
  "w-full rounded border border-encre/25 bg-surface px-3 py-2 text-base text-encre focus:outline-none focus:ring-2 focus:ring-framboise";

function Calculateur() {
  const router = useRouter();
  const parametres = useSearchParams();

  const [patrons, setPatrons] = useState<Patron[]>([]);
  const [materiaux, setMateriaux] = useState<Materiau[]>([]);
  const [produits, setProduits] = useState<ProduitListe[]>([]);
  const [tauxCents, setTauxCents] = useState(1500);
  const [tauxSaisi, setTauxSaisi] = useState("15");
  const [messageTaux, setMessageTaux] = useState("");
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");

  const [patronId, setPatronId] = useState(parametres.get("patron") ?? "");
  const [nb, setNb] = useState(1);
  const [choixTissus, setChoixTissus] = useState<Record<string, ChoixEmplacement>>({});
  const [choixFournitures, setChoixFournitures] = useState<Record<string, string>>({});
  const [schemaVisible, setSchemaVisible] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [p, m, r, pr] = await Promise.all([
        appelAdmin<Patron[]>("/api/admin/patrons"),
        appelAdmin<Materiau[]>("/api/admin/materiaux"),
        appelAdmin<{ tauxHoraireCents: number }>("/api/admin/atelier/reglages"),
        appelAdmin<ProduitListe[]>("/api/admin/produits"),
      ]);
      if ([p, m, r].some((x) => !x.ok && x.nonAutorise)) return router.push("/admin");
      const erreurs: string[] = [];
      if (p.ok) setPatrons(p.data);
      else erreurs.push(p.code === "TABLE_ABSENTE" ? "La table des patrons n'existe pas encore dans Supabase." : p.erreur);
      if (m.ok) setMateriaux(m.data);
      else erreurs.push(m.code === "TABLE_ABSENTE" ? "La table du matériel n'existe pas encore dans Supabase." : m.erreur);
      setErreur(erreurs.join(" "));
      if (r.ok) {
        setTauxCents(r.data.tauxHoraireCents);
        setTauxSaisi(String(r.data.tauxHoraireCents / 100).replace(".", ","));
      }
      if (pr.ok) setProduits(pr.data);
      setChargement(false);
    })();
  }, [router]);

  const patron = patrons.find((p) => p.id === patronId);
  const tissus = materiaux.filter((m) => m.type === "tissu");
  const fournituresInventaire = materiaux.filter((m) => m.type === "fourniture");

  // Nouveau patron choisi : emplacements sans tissu, fournitures associées par leur nom.
  useEffect(() => {
    if (!patron) return;
    setChoixTissus(
      Object.fromEntries(emplacementsDuPatron(patron).map((e) => [e, { materiauId: "", rotationPermise: true }]))
    );
    setChoixFournitures(
      Object.fromEntries(patron.fournitures.map((f) => [f.id, fournitureProbable(f, materiaux)?.id ?? ""]))
    );
    setNb(1);
  }, [patron, materiaux]);

  const resultat = useMemo(() => {
    if (!patron) return null;
    const parId = new Map(materiaux.map((m) => [m.id, m]));
    return calculerPrixDeRevient({
      patron,
      nbProduits: nb,
      tauxHoraireCents: tauxCents,
      tissus: emplacementsDuPatron(patron).map((e) => ({
        emplacement: e,
        materiau: parId.get(choixTissus[e]?.materiauId ?? ""),
        rotationPermise: choixTissus[e]?.rotationPermise ?? true,
      })),
      fournitures: Object.fromEntries(
        patron.fournitures.map((f) => [f.id, parId.get(choixFournitures[f.id] ?? "")])
      ),
    });
  }, [patron, materiaux, nb, tauxCents, choixTissus, choixFournitures]);

  const produitLie = patron?.produitId ? produits.find((p) => p.id === patron.produitId) : undefined;

  const enregistrerTaux = async () => {
    const valeur = parseFloat(tauxSaisi.replace(",", "."));
    if (!Number.isFinite(valeur) || valeur < 0) return setMessageTaux("Taux invalide.");
    const cents = Math.round(valeur * 100);
    setTauxCents(cents);
    const r = await appelAdmin<{ tauxHoraireCents: number }>("/api/admin/atelier/reglages", {
      method: "PUT",
      body: JSON.stringify({ tauxHoraireCents: cents }),
    });
    setMessageTaux(r.ok ? "Taux enregistré." : `Appliqué ici seulement : ${r.erreur}`);
  };

  const choisirTissu = (emplacement: string, materiauId: string) =>
    setChoixTissus((c) => ({ ...c, [emplacement]: { ...c[emplacement], materiauId } }));

  if (chargement) {
    return (
      <div className="flex flex-1 items-center justify-center bg-fond">
        <Loader2 className="h-8 w-8 animate-spin text-framboise" />
      </div>
    );
  }

  return (
    <div className="flex-1 bg-fond">
      <header className="border-b border-encre/10 bg-surface">
        <div className="mx-auto max-w-2xl px-4 py-4">
          <h1 className="font-titre text-2xl text-encre">Prix de revient</h1>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6 pb-40 text-encre">
        {erreur && (
          <p role="alert" className="mb-6 border border-erreur bg-erreur/10 px-4 py-2 text-sm text-erreur">
            {erreur}
          </p>
        )}

        <label htmlFor="patron" className="mb-2 block text-sm">
          Produit à fabriquer
        </label>
        <select id="patron" value={patronId} onChange={(e) => setPatronId(e.target.value)} className={champ}>
          <option value="">Choisir un patron...</option>
          {patrons.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nom}
            </option>
          ))}
        </select>
        {patrons.length === 0 && !erreur && (
          <p className="mt-2 text-sm text-encre/70">
            Aucun patron pour l&apos;instant.{" "}
            <Link href="/admin/patrons/nouveau" className="text-framboise underline">
              Créer un patron
            </Link>
          </p>
        )}

        {patron && resultat && (
          <>
            {/* Quantité fabriquée à la fois */}
            <div className="mt-6 flex items-center justify-between gap-4">
              <div>
                <p>Combien à la fois</p>
                {patron.tailleLot && (
                  <p className="text-sm text-encre/70">Temps en lot dès {patron.tailleLot}</p>
                )}
              </div>
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => setNb((n) => Math.max(1, n - 1))}
                  aria-label="Une de moins"
                  className="rounded-l border border-encre/25 bg-surface p-3"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-12 border-y border-encre/25 bg-surface py-2 text-center font-titre text-lg" aria-live="polite">
                  {nb}
                </span>
                <button
                  type="button"
                  onClick={() => setNb((n) => Math.min(50, n + 1))}
                  aria-label="Une de plus"
                  className="rounded-r border border-encre/25 bg-surface p-3"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Tissus, un choix par emplacement */}
            {resultat.tissus.map((ligne) => {
              const choix = choixTissus[ligne.emplacement];
              return (
                <section key={ligne.emplacement} className="mt-10">
                  <h2 className="mb-4 font-titre text-lg">Tissu : {ligne.emplacement}</h2>
                  {tissus.length === 0 ? (
                    <p className="text-sm text-encre/70">
                      Aucun tissu dans l&apos;inventaire.{" "}
                      <Link href="/admin/materiel/nouveau" className="text-framboise underline">
                        Ajouter un tissu
                      </Link>
                    </p>
                  ) : (
                    <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-2" role="radiogroup" aria-label={`Tissu ${ligne.emplacement}`}>
                      {tissus.map((t) => {
                        const actif = choix?.materiauId === t.id;
                        const c = coutsTissu(t);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            role="radio"
                            aria-checked={actif}
                            onClick={() => choisirTissu(ligne.emplacement, t.id)}
                            className={`w-28 flex-none snap-start border-2 bg-surface text-left ${actif ? "border-framboise" : "border-transparent"}`}
                          >
                            <div className="aspect-square bg-fond">
                              {t.photo ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={t.photo} alt="" className={`h-full w-full object-cover ${t.quantiteRestante <= 0 ? "opacity-40" : ""}`} />
                              ) : (
                                <div className="flex h-full items-center justify-center text-encre/40">
                                  <Scissors className="h-6 w-6" />
                                </div>
                              )}
                            </div>
                            <span className="block px-2 pt-1 text-sm leading-tight">{t.nom}</span>
                            <span className="block px-2 pb-2 text-xs text-encre/70">
                              {c ? `${argent(c.parMetreLineaire)} / m` : ""}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <label className="mt-2 flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={choix ? !choix.rotationPermise : false}
                      onChange={(e) =>
                        setChoixTissus((c) => ({
                          ...c,
                          [ligne.emplacement]: { ...c[ligne.emplacement], rotationPermise: !e.target.checked },
                        }))
                      }
                      className="h-5 w-5 accent-lichen"
                    />
                    Motif à sens unique (ne pas tourner les pièces)
                  </label>

                  {ligne.placement && ligne.materiau && (
                    <div className="mt-4 border-l-4 border-lichen bg-surface px-4 py-4 text-sm">
                      <p>
                        {longueurLisible(ligne.placement.longueurCm)} de long
                        {nb > 1 && ` pour ${nb}, soit ${longueurLisible(ligne.longueurParProduitCm)} chacune`} · chute{" "}
                        {Math.round(ligne.placement.tauxChute * 100)} %
                      </p>
                      <p className="mt-1">
                        Coût du tissu : <span className="text-framboise">{argent(ligne.coutParProduit)}</span> par produit
                      </p>
                      {!ligne.stockSuffisant && (
                        <p className="mt-1 text-erreur">
                          Stock insuffisant : il reste {longueurLisible(ligne.materiau.quantiteRestante)}, il en faut{" "}
                          {longueurLisible(ligne.placement.longueurCm)}.
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => setSchemaVisible((v) => (v === ligne.emplacement ? null : ligne.emplacement))}
                        className="mt-2 text-framboise underline"
                      >
                        {schemaVisible === ligne.emplacement ? "Masquer le placement" : "Voir le placement"}
                      </button>
                      {schemaVisible === ligne.emplacement && (
                        <div className="mt-4">
                          <SchemaPlacement placement={ligne.placement} />
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            })}

            {/* Fournitures */}
            {resultat.fournitures.length > 0 && (
              <section className="mt-10">
                <h2 className="mb-4 font-titre text-lg">Fournitures</h2>
                <ul className="space-y-4">
                  {resultat.fournitures.map((ligne) => (
                    <li key={ligne.fourniture.id}>
                      <div className="mb-2 flex justify-between gap-4 text-sm">
                        <span>
                          {ligne.fourniture.nom} ({ligne.fourniture.quantite} {ligne.fourniture.unite})
                        </span>
                        <span className="text-framboise">{ligne.chiffree ? argent(ligne.coutParProduit) : "—"}</span>
                      </div>
                      <select
                        aria-label={`Fourniture de l'inventaire pour ${ligne.fourniture.nom}`}
                        value={choixFournitures[ligne.fourniture.id] ?? ""}
                        onChange={(e) => setChoixFournitures((c) => ({ ...c, [ligne.fourniture.id]: e.target.value }))}
                        className={champ}
                      >
                        <option value="">Non comptée</option>
                        {fournituresInventaire.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.nom}
                            {m.couleur ? ` (${m.couleur})` : ""}
                          </option>
                        ))}
                      </select>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Main-d'œuvre */}
            <section className="mt-10">
              <h2 className="mb-4 font-titre text-lg">Main-d&apos;œuvre</h2>
              <p className="text-sm">
                {dureeLisible(resultat.minutesParProduit)} par produit
                {resultat.tempsEnLot && " (temps en lot)"} ·{" "}
                <span className="text-framboise">{argent(resultat.coutMainOeuvre)}</span>
              </p>
              <div className="mt-4 flex items-end gap-2">
                <div className="flex-1">
                  <label htmlFor="taux" className="mb-2 block text-sm">
                    Taux horaire ($)
                  </label>
                  <input
                    id="taux"
                    inputMode="decimal"
                    value={tauxSaisi}
                    onChange={(e) => {
                      setTauxSaisi(e.target.value);
                      setMessageTaux("");
                    }}
                    className={champ}
                  />
                </div>
                <button type="button" onClick={enregistrerTaux} className="rounded border border-encre/25 bg-surface px-4 py-2 text-base">
                  Enregistrer
                </button>
              </div>
              {messageTaux && <p className="mt-2 text-sm text-encre/70">{messageTaux}</p>}
            </section>

            {resultat.avertissements.length > 0 && (
              <ul className="mt-10 space-y-2 border-t border-dashed border-encre/25 pt-4 text-sm text-encre/70">
                {resultat.avertissements.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            )}

            {/* Total, toujours visible en bas de l'écran */}
            <div className="fixed inset-x-0 bottom-0 z-40 border-t border-encre/10 bg-surface px-4 py-4">
              <div className="mx-auto max-w-2xl">
                <dl className="grid grid-cols-3 gap-2 text-xs text-encre/70">
                  <div>
                    <dt>Tissus</dt>
                    <dd className="text-sm text-encre">{argent(resultat.coutTissus)}</dd>
                  </div>
                  <div>
                    <dt>Fournitures</dt>
                    <dd className="text-sm text-encre">{argent(resultat.coutFournitures)}</dd>
                  </div>
                  <div>
                    <dt>Temps</dt>
                    <dd className="text-sm text-encre">{argent(resultat.coutMainOeuvre)}</dd>
                  </div>
                </dl>
                <div className="mt-2 flex items-baseline justify-between gap-4">
                  <span className="font-titre text-lg">Coût : {argent(resultat.total)}</span>
                  <span className="rounded bg-safran px-3 py-1 font-titre text-lg">Prix : {argent(resultat.prixSuggere)}</span>
                </div>
                {produitLie && (
                  <p className="mt-1 text-sm text-encre/70">
                    Sur le site : {argent(produitLie.prix)}
                    {Math.abs(produitLie.prix - resultat.total) >= 0.01 &&
                      ` (${produitLie.prix >= resultat.total ? "+" : "−"}${argent(Math.abs(produitLie.prix - resultat.total))} par rapport au coût)`}
                  </p>
                )}
              </div>
            </div>
          </>
        )}

        {!patron && patrons.length > 0 && (
          <div className="py-16 text-center text-encre/70">
            <Calculator className="mx-auto mb-4 h-10 w-10 opacity-50" />
            <p>Choisissez un patron pour calculer son prix.</p>
          </div>
        )}
      </main>
    </div>
  );
}

// useSearchParams exige une frontière Suspense dans l'App Router.
export default function CalculateurPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center bg-fond">
          <Loader2 className="h-8 w-8 animate-spin text-framboise" />
        </div>
      }
    >
      <Calculateur />
    </Suspense>
  );
}
