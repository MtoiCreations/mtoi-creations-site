"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Loader2, Plus, Search } from "lucide-react";
import { appelAdmin } from "@/lib/adminApi";
import { Patron, dureeLisible } from "@/lib/patronsCalculs";

export default function PatronsPage() {
  const router = useRouter();
  const [patrons, setPatrons] = useState<Patron[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");
  const [tableAbsente, setTableAbsente] = useState(false);
  const [recherche, setRecherche] = useState("");

  useEffect(() => {
    (async () => {
      const r = await appelAdmin<Patron[]>("/api/admin/patrons");
      if (r.ok) setPatrons(r.data);
      else if (r.nonAutorise) return router.push("/admin");
      else if (r.code === "TABLE_ABSENTE") setTableAbsente(true);
      else setErreur(r.erreur);
      setChargement(false);
    })();
  }, [router]);

  const visibles = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return q ? patrons.filter((p) => [p.nom, p.description].some((v) => v?.toLowerCase().includes(q))) : patrons;
  }, [patrons, recherche]);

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
            <h1 className="flex-1 font-titre text-2xl text-encre">Patrons</h1>
            <Link href="/admin/patrons/nouveau" className="flex items-center gap-2 rounded bg-safran px-4 py-2 font-titre text-base text-encre">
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
              placeholder="Rechercher un patron..."
              aria-label="Rechercher un patron"
              className="w-full rounded border border-encre/25 bg-surface py-2 pl-10 pr-4 text-base focus:outline-none focus:ring-2 focus:ring-framboise"
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6">
        {tableAbsente ? (
          <div className="border border-encre/25 bg-surface p-6 text-encre">
            <h2 className="mb-2 font-titre text-lg">Une dernière étape de configuration</h2>
            <p className="max-w-prose text-sm leading-relaxed">
              La table des patrons n&apos;existe pas encore dans Supabase. Dans Supabase, ouvrez « SQL Editor »,
              collez le contenu du fichier <code>supabase/atelier-02-patrons.sql</code> du dépôt, puis cliquez sur
              « Run ». Revenez ensuite sur cette page.
            </p>
          </div>
        ) : erreur ? (
          <p role="alert" className="border border-erreur bg-erreur/10 px-4 py-2 text-sm text-erreur">
            {erreur}
          </p>
        ) : visibles.length === 0 ? (
          <div className="py-16 text-center text-encre/70">
            <BookOpen className="mx-auto mb-4 h-10 w-10 opacity-50" />
            {recherche ? (
              <p>Aucun patron ne correspond à cette recherche.</p>
            ) : (
              <>
                <p>Aucun patron pour l&apos;instant.</p>
                <Link href="/admin/patrons/nouveau" className="mt-4 inline-block text-framboise underline">
                  Ajouter votre premier patron
                </Link>
              </>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-dashed divide-encre/25">
            {visibles.map((p) => {
              const nbPieces = p.pieces.reduce((n, piece) => n + piece.quantite, 0);
              return (
                <li key={p.id}>
                  <Link href={`/admin/patrons/${p.id}`} className="flex gap-4 py-4">
                    <div className="h-20 w-20 flex-none bg-surface">
                      {p.photos[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.photos[0]} alt="" loading="lazy" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-encre/40">
                          <BookOpen className="h-6 w-6" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-titre text-base text-encre">{p.nom}</h2>
                      <p className="text-sm text-encre/70">
                        {nbPieces} {nbPieces > 1 ? "pièces" : "pièce"} · {p.etapes.length}{" "}
                        {p.etapes.length > 1 ? "étapes" : "étape"}
                        {p.tempsUnitaireMin !== undefined && ` · ${dureeLisible(p.tempsUnitaireMin)}`}
                      </p>
                      <p className="text-sm text-lichen">{p.origine === "achete" ? "Patron acheté" : "Création"}</p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
