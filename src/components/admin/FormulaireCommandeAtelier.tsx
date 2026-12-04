"use client";

import { useState } from "react";
import { Loader2, Minus, Plus, X } from "lucide-react";
import SelecteurTissu from "@/components/admin/SelecteurTissu";
import { CommandeAtelier, CommandeAtelierSaisie, totalCommande } from "@/lib/carnetCalculs";
import { Materiau, argent } from "@/lib/materiauxCalculs";
import { Patron, nouvelId } from "@/lib/patronsCalculs";
import { calculerPrixDeRevient, emplacementsDuPatron, fournitureProbable } from "@/lib/prixCalculs";

// Formulaire d'une commande du carnet : le client, puis un ou plusieurs articles.
// Un article peut être lié à un patron : on choisit alors ses tissus (en photo) et
// ses fournitures, ce qui donne un prix suggéré et, plus tard, le retrait de
// l'inventaire. Le prix peut rester vide et être ajouté une fois l'article fini.

const champBase =
  "rounded border border-encre/25 bg-surface px-3 py-2 text-base text-encre focus:outline-none focus:ring-2 focus:ring-framboise";
const champ = `w-full ${champBase}`;
const etiquette = "mb-2 block text-sm text-encre";
const titreSection = "mb-4 mt-10 font-titre text-lg text-encre";

interface ArticleForm {
  id: string;
  description: string;
  patronId: string;
  quantite: number;
  details: string;
  tissus: Record<string, { materiauId: string; rotationPermise: boolean }>;
  fournitures: Record<string, string>;
  prix: string;
}

interface Props {
  initial?: CommandeAtelier;
  patrons: Patron[];
  materiaux: Materiau[];
  tauxHoraireCents: number;
  libelleBouton: string;
  onEnregistrer: (saisie: CommandeAtelierSaisie) => Promise<string | null>;
}

function lirePrixCents(s: string): number | undefined {
  if (!s.trim()) return undefined;
  const n = parseFloat(s.replace(",", ".").replace(/\s/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
}

function enTexteArgent(cents: number | undefined): string {
  return cents === undefined ? "" : (cents / 100).toFixed(2).replace(".", ",");
}

// Identifiant fixe pour le premier article d'un formulaire vide (hydratation).
const articleVide = (id = nouvelId()): ArticleForm => ({
  id,
  description: "",
  patronId: "",
  quantite: 1,
  details: "",
  tissus: {},
  fournitures: {},
  prix: "",
});

export default function FormulaireCommandeAtelier({
  initial,
  patrons,
  materiaux,
  tauxHoraireCents,
  libelleBouton,
  onEnregistrer,
}: Props) {
  const [clientNom, setClientNom] = useState(initial?.clientNom ?? "");
  const [clientContact, setClientContact] = useState(initial?.clientContact ?? "");
  const [dateCommande, setDateCommande] = useState(initial?.dateCommande ?? new Date().toISOString().slice(0, 10));
  const [dateSouhaitee, setDateSouhaitee] = useState(initial?.dateSouhaitee ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [articles, setArticles] = useState<ArticleForm[]>(
    initial?.articles.map((a) => ({
      id: a.id,
      description: a.description,
      patronId: a.patronId ?? "",
      quantite: a.quantite,
      details: a.details ?? "",
      tissus: Object.fromEntries(a.tissus.map((t) => [t.emplacement, { materiauId: t.materiauId, rotationPermise: t.rotationPermise }])),
      fournitures: a.fournitures,
      prix: enTexteArgent(a.prixCents),
    })) ?? [articleVide("article-1")]
  );
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreur, setErreur] = useState("");

  const tissus = materiaux.filter((m) => m.type === "tissu");
  const fournituresInventaire = materiaux.filter((m) => m.type === "fourniture");
  const parId = new Map(materiaux.map((m) => [m.id, m]));

  const majArticle = (id: string, champs: Partial<ArticleForm>) =>
    setArticles((as) => as.map((a) => (a.id === id ? { ...a, ...champs } : a)));

  // Choisir un patron : description proposée, emplacements de tissu vides,
  // fournitures associées à l'inventaire par leur nom.
  const choisirPatron = (article: ArticleForm, patronId: string) => {
    const patron = patrons.find((p) => p.id === patronId);
    const anciennePatron = patrons.find((p) => p.id === article.patronId);
    majArticle(article.id, {
      patronId,
      description: !article.description || article.description === anciennePatron?.nom ? patron?.nom ?? "" : article.description,
      tissus: patron
        ? Object.fromEntries(emplacementsDuPatron(patron).map((e) => [e, { materiauId: "", rotationPermise: true }]))
        : {},
      fournitures: patron
        ? Object.fromEntries(
            patron.fournitures.map((f) => [f.id, fournitureProbable(f, materiaux)?.id ?? ""]).filter(([, v]) => v)
          )
        : {},
    });
  };

  const prixSuggere = (a: ArticleForm): number | null => {
    const patron = patrons.find((p) => p.id === a.patronId);
    if (!patron) return null;
    const r = calculerPrixDeRevient({
      patron,
      nbProduits: a.quantite,
      tauxHoraireCents,
      tissus: emplacementsDuPatron(patron).map((e) => ({
        emplacement: e,
        materiau: parId.get(a.tissus[e]?.materiauId ?? ""),
        rotationPermise: a.tissus[e]?.rotationPermise ?? true,
      })),
      fournitures: Object.fromEntries(patron.fournitures.map((f) => [f.id, parId.get(a.fournitures[f.id] ?? "")])),
    });
    return r.prixSuggere * a.quantite;
  };

  const versSaisie = (): CommandeAtelierSaisie | string => {
    if (!clientNom.trim()) return "Le nom du client est requis.";
    const remplis = articles.filter((a) => a.description.trim() || a.patronId);
    if (remplis.length === 0) return "Ajoutez au moins un article.";
    for (const a of remplis) {
      if (!a.description.trim()) return "Chaque article a besoin d'une description.";
      if (Number.isNaN(lirePrixCents(a.prix))) return `« ${a.description} » : le prix est invalide.`;
    }
    return {
      clientNom,
      clientContact,
      dateCommande,
      dateSouhaitee: dateSouhaitee || undefined,
      notes,
      articles: remplis.map((a) => ({
        id: a.id,
        description: a.description,
        patronId: a.patronId || undefined,
        quantite: a.quantite,
        details: a.details,
        tissus: Object.entries(a.tissus)
          .filter(([, t]) => t.materiauId)
          .map(([emplacement, t]) => ({ emplacement, materiauId: t.materiauId, rotationPermise: t.rotationPermise })),
        fournitures: Object.fromEntries(Object.entries(a.fournitures).filter(([, v]) => v)),
        prixCents: lirePrixCents(a.prix),
      })),
    };
  };

  const apercu = versSaisie();
  const total = typeof apercu === "string" ? null : totalCommande(apercu.articles);

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur("");
    const saisie = versSaisie();
    if (typeof saisie === "string") return setErreur(saisie);
    setEnregistrement(true);
    const message = await onEnregistrer(saisie);
    setEnregistrement(false);
    if (message) setErreur(message);
  };

  return (
    <form onSubmit={soumettre} className="pb-32 text-encre">
      {initial?.inventaireDeduit && (
        <p className="mb-6 border-l-4 border-safran bg-surface px-4 py-2 text-sm">
          Le matériel de cette commande a déjà été retiré de l&apos;inventaire. Changer les tissus ici ne
          modifie pas l&apos;inventaire : ajustez-le au besoin dans Matériel.
        </p>
      )}

      <h2 className="mb-4 font-titre text-lg">Client</h2>
      <div className="space-y-4">
        <div>
          <label htmlFor="client" className={etiquette}>
            Nom
          </label>
          <input id="client" value={clientNom} onChange={(e) => setClientNom(e.target.value)} className={champ} required />
        </div>
        <div>
          <label htmlFor="contact" className={etiquette}>
            Téléphone ou courriel
          </label>
          <input id="contact" value={clientContact} onChange={(e) => setClientContact(e.target.value)} className={champ} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="date" className={etiquette}>
              Commandée le
            </label>
            <input id="date" type="date" value={dateCommande} onChange={(e) => setDateCommande(e.target.value)} className={champ} />
          </div>
          <div>
            <label htmlFor="souhaitee" className={etiquette}>
              Pour le
            </label>
            <input id="souhaitee" type="date" value={dateSouhaitee} onChange={(e) => setDateSouhaitee(e.target.value)} className={champ} />
          </div>
        </div>
      </div>

      <h2 className={titreSection}>Articles</h2>
      <ol className="space-y-6">
        {articles.map((a, i) => {
          const patron = patrons.find((p) => p.id === a.patronId);
          const suggere = prixSuggere(a);
          return (
            <li key={a.id} className="border border-encre/15 bg-surface p-4">
              <div className="mb-4 flex items-center justify-between gap-2">
                <span className="font-titre">Article {i + 1}</span>
                {articles.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setArticles((as) => as.filter((x) => x.id !== a.id))}
                    aria-label={`Retirer l'article ${i + 1}`}
                    className="p-2 text-encre/70"
                  >
                    <X className="h-5 w-5" />
                  </button>
                )}
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor={`patron-${a.id}`} className={etiquette}>
                    Patron
                  </label>
                  <select id={`patron-${a.id}`} value={a.patronId} onChange={(e) => choisirPatron(a, e.target.value)} className={champ}>
                    <option value="">Sans patron</option>
                    {patrons.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nom}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <label htmlFor={`desc-${a.id}`} className={etiquette}>
                      Article demandé
                    </label>
                    <input
                      id={`desc-${a.id}`}
                      value={a.description}
                      onChange={(e) => majArticle(a.id, { description: e.target.value })}
                      className={champ}
                      placeholder="Ex. Pochette fidèle"
                    />
                  </div>
                  <div className="flex flex-none items-center" role="group" aria-label="Quantité">
                    <button
                      type="button"
                      onClick={() => majArticle(a.id, { quantite: Math.max(1, a.quantite - 1) })}
                      aria-label="Une de moins"
                      className="rounded-l border border-encre/25 p-3"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-10 border-y border-encre/25 py-2 text-center">{a.quantite}</span>
                    <button
                      type="button"
                      onClick={() => majArticle(a.id, { quantite: Math.min(999, a.quantite + 1) })}
                      aria-label="Une de plus"
                      className="rounded-r border border-encre/25 p-3"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor={`details-${a.id}`} className={etiquette}>
                    Couleurs et détails
                  </label>
                  <textarea
                    id={`details-${a.id}`}
                    value={a.details}
                    onChange={(e) => majArticle(a.id, { details: e.target.value })}
                    rows={2}
                    className={`${champ} resize-y`}
                    placeholder="Ex. fermeture rose, prénom brodé « Léa »"
                  />
                </div>

                {patron &&
                  emplacementsDuPatron(patron).map((emplacement) => {
                    const choix = a.tissus[emplacement] ?? { materiauId: "", rotationPermise: true };
                    return (
                      <div key={emplacement}>
                        <p className={etiquette}>Tissu : {emplacement}</p>
                        {tissus.length === 0 ? (
                          <p className="text-sm text-encre/70">Aucun tissu dans l&apos;inventaire.</p>
                        ) : (
                          <SelecteurTissu
                            tissus={tissus}
                            valeur={choix.materiauId}
                            onChange={(id) => majArticle(a.id, { tissus: { ...a.tissus, [emplacement]: { ...choix, materiauId: id } } })}
                            libelle={`Tissu ${emplacement}, article ${i + 1}`}
                          />
                        )}
                        <label className="mt-2 flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={!choix.rotationPermise}
                            onChange={(e) =>
                              majArticle(a.id, {
                                tissus: { ...a.tissus, [emplacement]: { ...choix, rotationPermise: !e.target.checked } },
                              })
                            }
                            className="h-5 w-5 accent-lichen"
                          />
                          Motif à sens unique
                        </label>
                      </div>
                    );
                  })}

                {patron && patron.fournitures.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm">Fournitures</p>
                    {patron.fournitures.map((f) => (
                      <select
                        key={f.id}
                        aria-label={`Fourniture de l'inventaire pour ${f.nom}`}
                        value={a.fournitures[f.id] ?? ""}
                        onChange={(e) => majArticle(a.id, { fournitures: { ...a.fournitures, [f.id]: e.target.value } })}
                        className={champ}
                      >
                        <option value="">{f.nom} : non comptée</option>
                        {fournituresInventaire.map((m) => (
                          <option key={m.id} value={m.id}>
                            {f.nom} : {m.nom}
                            {m.couleur ? ` (${m.couleur})` : ""}
                          </option>
                        ))}
                      </select>
                    ))}
                  </div>
                )}

                <div>
                  <label htmlFor={`prix-${a.id}`} className={etiquette}>
                    Prix {a.quantite > 1 ? `pour les ${a.quantite}` : ""} ($), à remplir maintenant ou plus tard
                  </label>
                  <div className="flex gap-2">
                    <input
                      id={`prix-${a.id}`}
                      inputMode="decimal"
                      value={a.prix}
                      onChange={(e) => majArticle(a.id, { prix: e.target.value })}
                      className={`min-w-0 flex-1 ${champBase}`}
                    />
                    {suggere !== null && suggere > 0 && (
                      <button
                        type="button"
                        onClick={() => majArticle(a.id, { prix: enTexteArgent(suggere * 100) })}
                        className="flex-none rounded border border-encre/25 px-3 text-sm"
                      >
                        Suggéré : {argent(suggere)}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        onClick={() => setArticles((as) => [...as, articleVide()])}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded border border-encre/25 bg-surface px-4 py-3 text-base"
      >
        <Plus className="h-5 w-5" /> Ajouter un article
      </button>

      <h2 className={titreSection}>Notes</h2>
      <textarea
        aria-label="Notes"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={3}
        className={`${champ} resize-y`}
        placeholder="Ex. livraison chez sa mère, acompte de 10 $ reçu..."
      />

      {erreur && (
        <p role="alert" className="mt-6 border border-erreur bg-erreur/10 px-4 py-2 text-sm text-erreur">
          {erreur}
        </p>
      )}

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-encre/10 bg-surface px-4 py-4">
        <div className="mx-auto max-w-2xl">
          {total && (
            <p className="mb-2 text-sm text-encre/70">
              Total : <span className="text-encre">{argent(total.cents / 100)}</span>
              {total.incomplet && " (des prix restent à venir)"}
            </p>
          )}
          <button
            type="submit"
            disabled={enregistrement}
            className="flex w-full items-center justify-center gap-2 rounded bg-safran py-3 font-titre text-base text-encre disabled:opacity-60"
          >
            {enregistrement && <Loader2 className="h-5 w-5 animate-spin" />}
            {libelleBouton}
          </button>
        </div>
      </div>
    </form>
  );
}
