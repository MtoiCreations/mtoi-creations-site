"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, NotebookPen, Plus } from "lucide-react";
import { appelAdmin } from "@/lib/adminApi";
import { CommandeAtelier, libelleStatut, totalCommande } from "@/lib/carnetCalculs";
import { argent } from "@/lib/materiauxCalculs";

// Carnet de commandes : les commandes prises hors du site, et un sommaire des
// ventes qui additionne celles du carnet et celles du site.

type Filtre = "en_cours" | "a_remettre" | "a_encaisser" | "toutes";

const FILTRES: { valeur: Filtre; libelle: string; garde: (c: CommandeAtelier) => boolean }[] = [
  { valeur: "en_cours", libelle: "En cours", garde: (c) => c.statut === "recue" || c.statut === "en_production" },
  { valeur: "a_remettre", libelle: "À remettre", garde: (c) => c.statut === "terminee" },
  { valeur: "a_encaisser", libelle: "À encaisser", garde: (c) => !c.payee && c.statut !== "annulee" },
  { valeur: "toutes", libelle: "Toutes", garde: () => true },
];

// Forme réduite d'une commande en ligne (GET /api/commandes).
interface CommandeEnLigne {
  id: string;
  dateCreation: string;
  statut: string;
  total: number;
}

const dateCourte = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("fr-CA", { day: "numeric", month: "short" });

export default function CarnetPage() {
  const router = useRouter();
  const [commandes, setCommandes] = useState<CommandeAtelier[]>([]);
  const [enLigne, setEnLigne] = useState<CommandeEnLigne[] | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");
  const [tableAbsente, setTableAbsente] = useState(false);
  const [filtre, setFiltre] = useState<Filtre>("en_cours");

  useEffect(() => {
    (async () => {
      const [c, l] = await Promise.all([
        appelAdmin<CommandeAtelier[]>("/api/admin/carnet"),
        appelAdmin<CommandeEnLigne[]>("/api/commandes"),
      ]);
      if (!c.ok && c.nonAutorise) return router.push("/admin");
      if (c.ok) setCommandes(c.data);
      else if (c.code === "TABLE_ABSENTE") setTableAbsente(true);
      else setErreur(c.erreur);
      if (l.ok && Array.isArray(l.data)) setEnLigne(l.data);
      setChargement(false);
    })();
  }, [router]);

  const visibles = useMemo(() => {
    const garde = FILTRES.find((f) => f.valeur === filtre)!.garde;
    return commandes.filter(garde);
  }, [commandes, filtre]);

  // Ventes : une commande du carnet compte à la date de son paiement ; une commande
  // en ligne, à sa date de création, dès qu'elle n'est ni en attente ni annulée.
  const ventes = useMemo(() => {
    const maintenant = new Date();
    const mois = maintenant.toLocaleDateString("en-CA").slice(0, 7);
    const annee = mois.slice(0, 4);
    const somme = { mois: 0, annee: 0, carnetMois: 0, enLigneMois: 0 };
    for (const c of commandes) {
      if (!c.payee || c.statut === "annulee" || !c.payeeLe) continue;
      const montant = totalCommande(c.articles).cents / 100;
      if (c.payeeLe.startsWith(annee)) somme.annee += montant;
      if (c.payeeLe.startsWith(mois)) {
        somme.mois += montant;
        somme.carnetMois += montant;
      }
    }
    for (const c of enLigne ?? []) {
      if (c.statut === "en_attente" || c.statut === "annulee") continue;
      const jour = new Date(c.dateCreation).toLocaleDateString("en-CA");
      if (jour.startsWith(annee)) somme.annee += c.total;
      if (jour.startsWith(mois)) {
        somme.mois += c.total;
        somme.enLigneMois += c.total;
      }
    }
    return somme;
  }, [commandes, enLigne]);

  const enLigneATraiter = (enLigne ?? []).filter((c) => ["payee", "en_production", "prete"].includes(c.statut)).length;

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
        <div className="mx-auto max-w-4xl px-4 py-4">
          <div className="flex items-center gap-4">
            <h1 className="flex-1 font-titre text-2xl text-encre">Carnet de commandes</h1>
            <Link href="/admin/carnet/nouvelle" className="flex items-center gap-2 rounded bg-safran px-4 py-2 font-titre text-base text-encre">
              <Plus className="h-5 w-5" />
              Nouvelle
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 text-encre">
        {/* Ventes */}
        <section aria-label="Ventes" className="grid grid-cols-2 gap-4 border-l-4 border-lichen bg-surface px-4 py-4">
          <div>
            <p className="text-sm text-encre/70">Ventes ce mois-ci</p>
            <p className="font-titre text-2xl">{argent(ventes.mois)}</p>
            <p className="text-xs text-encre/70">
              carnet {argent(ventes.carnetMois)} · site {argent(ventes.enLigneMois)}
            </p>
          </div>
          <div>
            <p className="text-sm text-encre/70">Cette année</p>
            <p className="font-titre text-2xl">{argent(ventes.annee)}</p>
          </div>
        </section>
        {enLigne === null && (
          <p className="mt-2 text-xs text-encre/70">Les commandes du site n&apos;ont pas pu être lues : seules celles du carnet sont comptées.</p>
        )}

        {enLigneATraiter > 0 && (
          <Link href="/admin/commandes" className="mt-4 block border border-encre/25 bg-surface px-4 py-3 text-sm">
            {enLigneATraiter} {enLigneATraiter > 1 ? "commandes du site attendent" : "commande du site attend"} votre attention ·{" "}
            <span className="text-framboise underline">Voir les commandes en ligne</span>
          </Link>
        )}

        {tableAbsente ? (
          <div className="mt-6 border border-encre/25 bg-surface p-6">
            <h2 className="mb-2 font-titre text-lg">Une dernière étape de configuration</h2>
            <p className="max-w-prose text-sm leading-relaxed">
              La table du carnet n&apos;existe pas encore dans Supabase. Dans Supabase, ouvrez « SQL Editor »,
              collez le contenu du fichier <code>supabase/atelier-04-carnet.sql</code> du dépôt, puis cliquez sur
              « Run ». Revenez ensuite sur cette page.
            </p>
          </div>
        ) : erreur ? (
          <p role="alert" className="mt-6 border border-erreur bg-erreur/10 px-4 py-2 text-sm text-erreur">
            {erreur}
          </p>
        ) : (
          <>
            <div className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4" role="tablist" aria-label="Filtrer les commandes">
              {FILTRES.map((f) => {
                const n = commandes.filter(f.garde).length;
                return (
                  <button
                    key={f.valeur}
                    type="button"
                    role="tab"
                    aria-selected={filtre === f.valeur}
                    onClick={() => setFiltre(f.valeur)}
                    className={`flex-none rounded border px-4 py-2 text-sm ${
                      filtre === f.valeur ? "border-encre bg-encre text-fond" : "border-encre/25 text-encre"
                    }`}
                  >
                    {f.libelle} {f.valeur !== "toutes" && n > 0 && `(${n})`}
                  </button>
                );
              })}
            </div>

            {visibles.length === 0 ? (
              <div className="py-16 text-center text-encre/70">
                <NotebookPen className="mx-auto mb-4 h-10 w-10 opacity-50" />
                {commandes.length === 0 ? (
                  <>
                    <p>Aucune commande dans le carnet pour l&apos;instant.</p>
                    <Link href="/admin/carnet/nouvelle" className="mt-4 inline-block text-framboise underline">
                      Inscrire une commande
                    </Link>
                  </>
                ) : (
                  <p>Rien ici pour l&apos;instant.</p>
                )}
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-dashed divide-encre/25">
                {visibles.map((c) => {
                  const total = totalCommande(c.articles);
                  const bientot =
                    c.dateSouhaitee &&
                    (c.statut === "recue" || c.statut === "en_production") &&
                    new Date(`${c.dateSouhaitee}T12:00:00`).getTime() - Date.now() < 7 * 86400000;
                  return (
                    <li key={c.id}>
                      <Link href={`/admin/carnet/${c.id}`} className="block py-4">
                        <div className="flex items-baseline justify-between gap-4">
                          <span className="font-titre">
                            <span className="text-encre/50">No {c.numero}</span> {c.clientNom}
                          </span>
                          <span className="whitespace-nowrap">
                            {total.cents > 0 ? argent(total.cents / 100) : ""}
                            {total.incomplet && <span className="text-encre/50"> +?</span>}
                          </span>
                        </div>
                        <p className="truncate text-sm text-encre/70">
                          {c.articles.map((a) => (a.quantite > 1 ? `${a.quantite} × ${a.description}` : a.description)).join(", ")}
                        </p>
                        <p className="mt-1 flex flex-wrap gap-x-4 text-sm">
                          <span className={c.statut === "annulee" ? "text-encre/50" : "text-lichen"}>{libelleStatut(c.statut)}</span>
                          <span className={c.payee ? "text-lichen" : "text-framboise"}>{c.payee ? "Payée" : "À payer"}</span>
                          <span className={bientot ? "text-framboise" : "text-encre/50"}>
                            {c.dateSouhaitee ? `pour le ${dateCourte(c.dateSouhaitee)}` : `reçue le ${dateCourte(c.dateCommande)}`}
                          </span>
                        </p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </main>
    </div>
  );
}
