"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Scissors, Search } from "lucide-react";
import {
  Materiau,
  argent,
  coutUnitaire,
  coutsTissu,
  longueurLisible,
  proportionRestante,
  quantite,
  valeurRestante,
} from "@/lib/materiauxCalculs";

type Filtre = "tous" | "tissu" | "fourniture";

const FILTRES: { valeur: Filtre; libelle: string }[] = [
  { valeur: "tous", libelle: "Tout" },
  { valeur: "tissu", libelle: "Tissus" },
  { valeur: "fourniture", libelle: "Fournitures" },
];

function restantLisible(m: Materiau): string {
  return m.type === "tissu"
    ? `${longueurLisible(m.quantiteRestante)} sur ${longueurLisible(m.quantiteAchetee)}`
    : `${quantite(m.quantiteRestante)} ${m.unite} sur ${quantite(m.quantiteAchetee)}`;
}

function coutLisible(m: Materiau): string {
  if (m.type === "tissu") {
    const c = coutsTissu(m);
    return c ? `${argent(c.parMetreLineaire)} / m` : "";
  }
  return `${argent(coutUnitaire(m))} / ${m.unite}`;
}

export default function MaterielPage() {
  const router = useRouter();
  const [materiaux, setMateriaux] = useState<Materiau[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");
  const [tableAbsente, setTableAbsente] = useState(false);
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [recherche, setRecherche] = useState("");

  useEffect(() => {
    const token = sessionStorage.getItem("adminAuth");
    if (!token) {
      router.push("/admin");
      return;
    }
    (async () => {
      try {
        const res = await fetch("/api/admin/materiaux", { headers: { Authorization: `Bearer ${token}` } });
        if (res.status === 401) return router.push("/admin");
        const data = await res.json();
        if (res.ok) setMateriaux(Array.isArray(data) ? data : []);
        else if (data.code === "TABLE_ABSENTE") setTableAbsente(true);
        else setErreur(data.error || "Impossible de charger le matériel.");
      } catch {
        setErreur("Impossible de charger le matériel. Vérifiez votre connexion.");
      } finally {
        setChargement(false);
      }
    })();
  }, [router]);

  const visibles = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return materiaux.filter(
      (m) =>
        (filtre === "tous" || m.type === filtre) &&
        (!q || [m.nom, m.couleur, m.categorie, m.fournisseur].some((v) => v?.toLowerCase().includes(q)))
    );
  }, [materiaux, filtre, recherche]);

  const valeurTotale = visibles.reduce((total, m) => total + valeurRestante(m), 0);

  if (chargement) {
    return (
      <div className="flex flex-1 items-center justify-center bg-fond">
        <Loader2 className="h-8 w-8 animate-spin text-framboise" />
      </div>
    );
  }

  return (
    <div className="flex-1 bg-fond">
      <header className="sticky top-0 z-40 border-b border-encre/10 bg-surface">
        <div className="mx-auto max-w-4xl px-4 py-4">
          <div className="flex items-center gap-4">
            <h1 className="flex-1 font-titre text-2xl text-encre">Matériel</h1>
            <Link
              href="/admin/materiel/nouveau"
              className="flex items-center gap-2 rounded bg-safran px-4 py-2 font-titre text-base text-encre"
            >
              <Plus className="h-5 w-5" />
              Ajouter
            </Link>
          </div>

          <div className="relative mt-4">
            <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-encre/65" />
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Nom, couleur, fournisseur..."
              aria-label="Rechercher dans le matériel"
              className="w-full rounded border border-encre/25 bg-surface py-2 pl-10 pr-4 text-base focus:outline-none focus:ring-2 focus:ring-framboise"
            />
          </div>

          <div className="mt-4 flex gap-2" role="tablist" aria-label="Type de matériel">
            {FILTRES.map((f) => (
              <button
                key={f.valeur}
                type="button"
                role="tab"
                aria-selected={filtre === f.valeur}
                onClick={() => setFiltre(f.valeur)}
                className={`rounded border px-4 py-2 text-sm transition-colors ${
                  filtre === f.valeur ? "border-encre bg-encre text-fond" : "border-encre/25 text-encre"
                }`}
              >
                {f.libelle}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6">
        {tableAbsente ? (
          <div className="border border-encre/25 bg-surface p-6 text-encre">
            <h2 className="mb-2 font-titre text-lg">Une dernière étape de configuration</h2>
            <p className="max-w-prose text-sm leading-relaxed">
              La table du matériel n&apos;existe pas encore dans Supabase. Dans Supabase, ouvrez « SQL Editor »,
              collez le contenu du fichier <code>supabase/atelier-01-materiaux.sql</code> du dépôt, puis cliquez
              sur « Run ». Revenez ensuite sur cette page.
            </p>
          </div>
        ) : erreur ? (
          <p role="alert" className="border border-erreur bg-erreur/10 px-4 py-2 text-sm text-erreur">
            {erreur}
          </p>
        ) : visibles.length === 0 ? (
          <div className="py-16 text-center text-encre/70">
            <Scissors className="mx-auto mb-4 h-10 w-10 opacity-50" />
            {recherche || filtre !== "tous" ? (
              <p>Aucun matériel ne correspond à cette recherche.</p>
            ) : (
              <>
                <p>Votre inventaire est vide pour l&apos;instant.</p>
                <Link href="/admin/materiel/nouveau" className="mt-4 inline-block text-framboise underline">
                  Ajouter votre premier tissu
                </Link>
              </>
            )}
          </div>
        ) : (
          <>
            <p className="mb-4 text-sm text-encre/70">
              {visibles.length} {visibles.length > 1 ? "articles" : "article"} · valeur en stock{" "}
              <span className="text-encre">{argent(valeurTotale)}</span>
            </p>

            {/* Grille photo d'abord : un tissu se reconnaît à son motif plus qu'à son nom */}
            <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
              {visibles.map((m) => {
                const reste = proportionRestante(m);
                const epuise = m.quantiteRestante <= 0;
                return (
                  <li key={m.id}>
                    <Link href={`/admin/materiel/${m.id}`} className="block">
                      <div className="relative aspect-square bg-surface">
                        {m.photo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={m.photo}
                            alt=""
                            loading="lazy"
                            className={`h-full w-full object-cover ${epuise ? "opacity-40" : ""}`}
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-encre/40">
                            <Scissors className="h-8 w-8" />
                          </div>
                        )}
                        {epuise && (
                          <span className="absolute left-2 top-2 rounded bg-encre px-2 py-1 text-xs text-fond">
                            Épuisé
                          </span>
                        )}
                      </div>
                      {/* Jauge du restant */}
                      <div className="h-1 bg-encre/10" aria-hidden="true">
                        <div className="h-1 bg-lichen" style={{ width: `${reste * 100}%` }} />
                      </div>
                      <h2 className="mt-2 font-titre text-base leading-tight text-encre">{m.nom}</h2>
                      {m.couleur && <p className="text-sm text-encre/70">{m.couleur}</p>}
                      <p className="mt-1 text-sm text-encre/70">{restantLisible(m)}</p>
                      <p className="text-sm text-framboise">{coutLisible(m)}</p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </main>
    </div>
  );
}
