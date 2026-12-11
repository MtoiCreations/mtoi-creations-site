"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Loader2, Pencil, Trash2 } from "lucide-react";
import { useDonneesAtelier } from "@/components/admin/useDonneesAtelier";
import { appelAdmin } from "@/lib/adminApi";
import {
  CommandeAtelier,
  MODES_PAIEMENT,
  STATUTS_ATELIER,
  StatutAtelier,
  calculerDeduction,
  libelleStatut,
  totalCommande,
} from "@/lib/carnetCalculs";
import { argent, longueurLisible, quantite } from "@/lib/materiauxCalculs";

// Fiche d'une commande du carnet : ce qu'il faut faire, où on en est, et les
// gestes (avancer l'étape, retirer le matériel, encaisser).

const SUIVANT: Partial<Record<StatutAtelier, { statut: StatutAtelier; libelle: string }>> = {
  recue: { statut: "en_production", libelle: "Commencer la fabrication" },
  en_production: { statut: "terminee", libelle: "Marquer terminée" },
  terminee: { statut: "livree", libelle: "Remise au client" },
};

const dateLisible = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" });

const quantiteLisible = (q: number, unite: string) =>
  unite === "cm" ? longueurLisible(q) : `${quantite(q)} ${unite === "unité" && q > 1 ? "unités" : unite}`;

export default function FicheCommandeAtelierPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const donnees = useDonneesAtelier();
  const [commande, setCommande] = useState<CommandeAtelier | null>(null);
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [confirmerFabrication, setConfirmerFabrication] = useState(false);
  const [retirerMateriel, setRetirerMateriel] = useState(true);
  const [modePaiement, setModePaiement] = useState(MODES_PAIEMENT[0]);

  useEffect(() => {
    (async () => {
      const r = await appelAdmin<CommandeAtelier>(`/api/admin/carnet/${params.id}`);
      if (r.ok) setCommande(r.data);
      else if (r.nonAutorise) router.push("/admin");
      else setErreur(r.erreur);
    })();
  }, [params.id, router]);

  // Aperçu de ce qui sera retiré ; le serveur refait le calcul au moment du retrait.
  const apercuDeduction = useMemo(
    () => (commande ? calculerDeduction(commande.articles, donnees.patrons, donnees.materiaux) : []),
    [commande, donnees.patrons, donnees.materiaux]
  );

  const agir = async (corps: Record<string, unknown>) => {
    setOccupe(true);
    setErreur("");
    const r = await appelAdmin<CommandeAtelier>(`/api/admin/carnet/${params.id}`, {
      method: "PATCH",
      body: JSON.stringify(corps),
    });
    if (r.ok) setCommande(r.data);
    else if (r.nonAutorise) router.push("/admin");
    else setErreur(r.erreur);
    setOccupe(false);
    setConfirmerFabrication(false);
  };

  const avancer = () => {
    const suivant = commande && SUIVANT[commande.statut];
    if (!suivant || !commande) return;
    // Commencer la fabrication propose de retirer le matériel : on montre d'abord quoi.
    if (suivant.statut === "en_production" && !commande.inventaireDeduit && apercuDeduction.length > 0) {
      setConfirmerFabrication(true);
      return;
    }
    agir({ statut: suivant.statut });
  };

  const annuler = () => {
    if (!commande) return;
    if (!window.confirm(`Annuler la commande no ${commande.numero}?`)) return;
    const restaurer =
      commande.inventaireDeduit &&
      window.confirm("Remettre dans l'inventaire le matériel retiré pour cette commande? (Choisissez Annuler si le tissu est déjà coupé.)");
    agir({ statut: "annulee", restaurer });
  };

  const supprimer = async () => {
    if (!commande || !window.confirm(`Supprimer définitivement la commande no ${commande.numero}?`)) return;
    setOccupe(true);
    const r = await appelAdmin(`/api/admin/carnet/${params.id}`, { method: "DELETE" });
    if (r.ok) return router.push("/admin/carnet");
    setErreur(r.erreur);
    setOccupe(false);
  };

  const total = commande ? totalCommande(commande.articles) : null;
  const suivant = commande ? SUIVANT[commande.statut] : undefined;
  const parId = new Map(donnees.materiaux.map((m) => [m.id, m]));

  return (
    <div className="flex-1 bg-fond">
      <header className="sticky top-0 z-40 border-b border-encre/10 bg-surface">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-4">
          <Link href="/admin/carnet" aria-label="Retour au carnet" className="-ml-2 p-2 text-encre/70">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="min-w-0 flex-1 truncate font-titre text-xl text-encre">
            {commande ? `No ${commande.numero} · ${commande.clientNom}` : "Commande"}
          </h1>
          {commande && (
            <>
              <Link href={`/admin/carnet/${params.id}/modifier`} aria-label="Modifier la commande" className="p-2 text-encre/70">
                <Pencil className="h-5 w-5" />
              </Link>
              <button type="button" onClick={supprimer} disabled={occupe} aria-label="Supprimer la commande" className="p-2 text-encre/70 disabled:opacity-50">
                <Trash2 className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6 text-encre">
        {erreur && (
          <p role="alert" className="mb-6 border border-erreur bg-erreur/10 px-4 py-2 text-sm text-erreur">
            {erreur}
          </p>
        )}
        {!commande ? (
          !erreur && (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-framboise" />
            </div>
          )
        ) : (
          <>
            {/* Où on en est */}
            <ol className="flex flex-wrap gap-x-2 gap-y-1 text-sm" aria-label="Étapes de la commande">
              {STATUTS_ATELIER.filter((s) => s.valeur !== "annulee").map((s, i, liste) => {
                const rang = liste.findIndex((x) => x.valeur === commande.statut);
                const faite = commande.statut !== "annulee" && i <= rang;
                return (
                  <li key={s.valeur} className={faite ? "text-lichen" : "text-encre/50"} aria-current={s.valeur === commande.statut ? "step" : undefined}>
                    {faite && <Check className="mr-1 inline h-4 w-4" />}
                    {s.libelle}
                    {i < liste.length - 1 && <span className="ml-2 text-encre/30">·</span>}
                  </li>
                );
              })}
            </ol>
            {commande.statut === "annulee" && <p className="mt-2 text-sm">Commande annulée.</p>}

            <p className="mt-6 text-sm text-encre/70">
              Commandée le {dateLisible(commande.dateCommande)}
              {commande.dateSouhaitee && ` · pour le ${dateLisible(commande.dateSouhaitee)}`}
            </p>
            {commande.clientContact && <p className="text-sm text-encre/70">{commande.clientContact}</p>}

            {/* Articles */}
            <ul className="mt-6 divide-y divide-dashed divide-encre/25 border-y border-dashed border-encre/25">
              {commande.articles.map((a) => (
                <li key={a.id} className="py-4">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="font-titre">
                      {a.quantite > 1 && <span className="text-framboise">{a.quantite} × </span>}
                      {a.description}
                    </span>
                    <span className="whitespace-nowrap">{a.prixCents !== undefined ? argent(a.prixCents / 100) : "Prix à venir"}</span>
                  </div>
                  {a.details && <p className="mt-1 whitespace-pre-line text-sm">{a.details}</p>}
                  {a.tissus.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {a.tissus.map((t) => {
                        const m = parId.get(t.materiauId);
                        return (
                          <span key={t.emplacement} className="flex items-center gap-2 text-sm text-encre/70">
                            {m?.photo && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={m.photo} alt="" className="h-8 w-8 object-cover" />
                            )}
                            {t.emplacement} : {m?.nom ?? "tissu retiré de l'inventaire"}
                          </span>
                        );
                      })}
                    </div>
                  )}
                  {a.patronId && (
                    <Link href={`/admin/patrons/${a.patronId}`} className="mt-2 inline-block text-sm text-framboise underline">
                      Voir le patron
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            {total && (
              <p className="mt-4 flex justify-between font-titre text-lg">
                <span>Total</span>
                <span>
                  {argent(total.cents / 100)}
                  {total.incomplet && <span className="ml-2 font-corps text-sm text-encre/70">(incomplet)</span>}
                </span>
              </p>
            )}
            {commande.notes && <p className="mt-4 whitespace-pre-line border-l-4 border-safran bg-surface px-4 py-2 text-sm">{commande.notes}</p>}

            {/* Avancer */}
            {suivant && !confirmerFabrication && (
              <button
                type="button"
                onClick={avancer}
                disabled={occupe}
                className="mt-10 flex w-full items-center justify-center gap-2 rounded bg-safran py-3 font-titre text-base disabled:opacity-60"
              >
                {occupe && <Loader2 className="h-5 w-5 animate-spin" />}
                {suivant.libelle}
              </button>
            )}

            {confirmerFabrication && (
              <section className="mt-10 border border-encre/25 bg-surface p-4">
                <h2 className="mb-2 font-titre text-lg">Commencer la fabrication</h2>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={retirerMateriel}
                    onChange={(e) => setRetirerMateriel(e.target.checked)}
                    className="mt-1 h-5 w-5 flex-none accent-lichen"
                  />
                  Retirer de l&apos;inventaire le matériel de cette commande (chutes comprises) :
                </label>
                <ul className="ml-7 mt-2 space-y-1 text-sm">
                  {apercuDeduction.map((l) => {
                    const m = parId.get(l.materiauId);
                    const manque = m && l.quantite > m.quantiteRestante;
                    return (
                      <li key={l.materiauId} className={manque ? "text-erreur" : ""}>
                        {l.nom} : {quantiteLisible(l.quantite, l.unite)}
                        {manque && ` (il n'en reste que ${quantiteLisible(m.quantiteRestante, m.unite)})`}
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setConfirmerFabrication(false)} className="rounded border border-encre/25 py-3">
                    Retour
                  </button>
                  <button
                    type="button"
                    onClick={() => agir(retirerMateriel ? { deduire: true } : { statut: "en_production" })}
                    disabled={occupe}
                    className="flex items-center justify-center gap-2 rounded bg-safran py-3 font-titre disabled:opacity-60"
                  >
                    {occupe && <Loader2 className="h-5 w-5 animate-spin" />}
                    Confirmer
                  </button>
                </div>
              </section>
            )}

            {/* Inventaire */}
            <section className="mt-10">
              <h2 className="mb-2 font-titre text-lg">Inventaire</h2>
              {commande.inventaireDeduit ? (
                <>
                  <p className="text-sm text-encre/70">Matériel retiré de l&apos;inventaire :</p>
                  <ul className="mt-2 space-y-1 text-sm">
                    {(commande.deduction ?? []).map((l) => (
                      <li key={l.materiauId}>
                        {l.nom} : {quantiteLisible(l.quantite, l.unite)}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => window.confirm("Remettre ce matériel dans l'inventaire?") && agir({ restaurer: true })}
                    disabled={occupe}
                    className="mt-2 text-sm text-framboise underline"
                  >
                    Remettre dans l&apos;inventaire
                  </button>
                </>
              ) : apercuDeduction.length === 0 ? (
                <p className="text-sm text-encre/70">
                  Aucun matériel à retirer : liez les articles à un patron et choisissez leurs tissus.
                </p>
              ) : commande.statut === "annulee" ? (
                <p className="text-sm text-encre/70">Rien n&apos;a été retiré de l&apos;inventaire.</p>
              ) : (
                <>
                  <p className="text-sm text-encre/70">Pas encore retiré.</p>
                  {commande.statut !== "recue" && (
                    <button
                      type="button"
                      onClick={() => window.confirm("Retirer maintenant le matériel de cette commande de l'inventaire?") && agir({ deduire: true })}
                      disabled={occupe}
                      className="mt-2 text-sm text-framboise underline"
                    >
                      Retirer le matériel maintenant
                    </button>
                  )}
                </>
              )}
            </section>

            {/* Paiement, indépendant de l'avancement */}
            <section className="mt-10">
              <h2 className="mb-2 font-titre text-lg">Paiement</h2>
              {commande.payee ? (
                <>
                  <p className="text-lichen">
                    <Check className="mr-1 inline h-4 w-4" />
                    Payée{commande.payeeLe && ` le ${dateLisible(commande.payeeLe)}`}
                    {commande.modePaiement && ` (${commande.modePaiement})`}
                  </p>
                  <button
                    type="button"
                    onClick={() => window.confirm("Marquer cette commande comme non payée?") && agir({ paiement: { payee: false } })}
                    disabled={occupe}
                    className="mt-2 text-sm text-framboise underline"
                  >
                    Annuler le paiement
                  </button>
                </>
              ) : (
                <div className="flex gap-2">
                  <select
                    aria-label="Mode de paiement"
                    value={modePaiement}
                    onChange={(e) => setModePaiement(e.target.value)}
                    className="min-w-0 flex-1 rounded border border-encre/25 bg-surface px-3 py-2 text-base"
                  >
                    {MODES_PAIEMENT.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      agir({ paiement: { payee: true, payeeLe: new Date().toLocaleDateString("en-CA"), modePaiement } })
                    }
                    disabled={occupe}
                    className="flex-none rounded border border-encre bg-encre px-4 py-2 text-fond disabled:opacity-60"
                  >
                    Marquer payée
                  </button>
                </div>
              )}
            </section>

            {/* Corrections */}
            <section className="mt-10 border-t border-dashed border-encre/25 pt-4">
              <label htmlFor="statut" className="mb-2 block text-sm text-encre/70">
                Corriger l&apos;étape
              </label>
              <div className="flex gap-2">
                <select
                  id="statut"
                  value={commande.statut}
                  onChange={(e) => {
                    const statut = e.target.value as StatutAtelier;
                    if (statut === "annulee") return annuler();
                    agir({ statut });
                  }}
                  disabled={occupe}
                  className="min-w-0 flex-1 rounded border border-encre/25 bg-surface px-3 py-2 text-base"
                >
                  {STATUTS_ATELIER.map((s) => (
                    <option key={s.valeur} value={s.valeur}>
                      {s.libelle}
                    </option>
                  ))}
                </select>
              </div>
              <p className="mt-2 text-sm text-encre/70">Étape actuelle : {libelleStatut(commande.statut)}</p>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
