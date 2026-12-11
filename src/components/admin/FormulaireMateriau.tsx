"use client";

import { useRef, useState } from "react";
import { Camera, Loader2, X } from "lucide-react";
import { televerserPhoto } from "@/lib/adminTeleversement";
import {
  Materiau,
  MateriauSaisie,
  TypeMateriau,
  UNITES_FOURNITURE,
  UNITES_LONGUEUR,
  UniteLongueur,
  argent,
  argentFin,
  coutUnitaire,
  coutsTissu,
  depuisCm,
  quantite,
  versCm,
} from "@/lib/materiauxCalculs";

// Formulaire partagé par « Nouveau matériau » et la fiche d'un matériau.
// Pensé d'abord pour le téléphone : champs pleine largeur, police de 16 px
// (sous 16 px, iOS zoome la page à chaque champ), bouton d'enregistrement
// toujours visible en bas de l'écran.

const CATEGORIES_TISSU = ["Coton", "Minky", "PUL", "Flanelle", "Polar", "Bambou", "Ouatine", "Doublure"];
const CATEGORIES_FOURNITURE = ["Fermeture éclair", "Bouton", "Bouton-pression", "Élastique", "Fil", "Biais", "Velcro", "Étiquette"];

// Sans largeur : le champ principal prend w-full (ou min-w-0 flex-1 à côté d'une
// unité), le sélecteur d'unité une largeur fixe. Deux classes de largeur sur le
// même élément se contrediraient.
const champBase =
  "rounded border border-encre/25 bg-surface px-3 py-2 text-base text-encre focus:outline-none focus:ring-2 focus:ring-framboise";
const champ = `w-full ${champBase}`;
const champAvecUnite = `min-w-0 flex-1 ${champBase}`;
const etiquette = "mb-2 block text-sm text-encre";

interface Props {
  initial?: Materiau;
  libelleBouton: string;
  onEnregistrer: (saisie: MateriauSaisie) => Promise<string | null>; // message d'erreur ou null
}

function texteNombre(n: number | undefined): string {
  return n === undefined ? "" : String(n).replace(".", ",");
}

function lireNombre(s: string): number {
  const n = parseFloat(s.replace(",", ".").replace(/\s/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

interface Exacte {
  texte: string;
  cm: number;
}

// Valeur en cm d'un texte saisi : la valeur exacte si le texte n'a pas été
// retouché depuis la dernière conversion, sinon le texte lu dans son unité.
function enCm(texte: string, exacte: Exacte | null, unite: UniteLongueur): number {
  if (exacte && exacte.texte === texte) return exacte.cm;
  const n = lireNombre(texte);
  return Number.isNaN(n) ? NaN : versCm(n, unite);
}

export default function FormulaireMateriau({ initial, libelleBouton, onEnregistrer }: Props) {
  const enCreation = !initial;
  const inputPhoto = useRef<HTMLInputElement>(null);

  const [type, setType] = useState<TypeMateriau>(initial?.type ?? "tissu");
  const [nom, setNom] = useState(initial?.nom ?? "");
  const [couleur, setCouleur] = useState(initial?.couleur ?? "");
  const [categorie, setCategorie] = useState(initial?.categorie ?? "");
  const [fournisseur, setFournisseur] = useState(initial?.fournisseur ?? "");
  const [dateAchat, setDateAchat] = useState(initial?.dateAchat ?? new Date().toISOString().slice(0, 10));
  const [photo, setPhoto] = useState(initial?.photo ?? "");
  const [prix, setPrix] = useState(initial ? texteNombre(initial.prixPayeCents / 100) : "");
  const [notes, setNotes] = useState(initial?.notes ?? "");

  // Tissu : laize et longueurs saisies dans l'unité choisie, converties en cm à l'envoi.
  const longueurInitiale = initial?.type === "tissu" ? initial.quantiteAchetee : 0;
  const [uniteLaize, setUniteLaize] = useState<UniteLongueur>("cm");
  const [uniteLongueur, setUniteLongueur] = useState<UniteLongueur>(longueurInitiale >= 100 || enCreation ? "m" : "cm");
  const [laize, setLaize] = useState(initial?.laizeCm ? texteNombre(initial.laizeCm) : "");
  // Valeur exacte en cm du texte affiché, quand ce texte vient d'une conversion :
  // sans elle, 112 cm affiché « 44,09 po » reviendrait à 111,99 cm.
  const [laizeExacte, setLaizeExacte] = useState<Exacte | null>(
    initial?.laizeCm ? { texte: texteNombre(initial.laizeCm), cm: initial.laizeCm } : null
  );

  // Quantités : pour un tissu, dans uniteLongueur ; pour une fourniture, dans uniteFourniture.
  const [uniteFourniture, setUniteFourniture] = useState(initial?.type === "fourniture" ? initial.unite : "unité");
  const versAffichage = (q: number | undefined) =>
    q === undefined ? "" : texteNombre(initial?.type === "tissu" ? depuisCm(q, uniteLongueur) : q);
  const [achetee, setAchetee] = useState(versAffichage(initial?.quantiteAchetee));
  const [restante, setRestante] = useState(versAffichage(initial?.quantiteRestante));
  const [acheteeExacte, setAcheteeExacte] = useState<Exacte | null>(
    initial?.type === "tissu" ? { texte: achetee, cm: initial.quantiteAchetee } : null
  );
  const [restanteExacte, setRestanteExacte] = useState<Exacte | null>(
    initial?.type === "tissu" ? { texte: restante, cm: initial.quantiteRestante } : null
  );

  const [televersement, setTeleversement] = useState(false);
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreur, setErreur] = useState("");

  // Changer d'unité convertit les valeurs déjà saisies au lieu de les réinterpréter.
  // Le texte est réaffiché dans la nouvelle unité, et sa valeur exacte en cm conservée.
  const convertir = (
    texte: string,
    exacte: Exacte | null,
    ancienne: UniteLongueur,
    nouvelle: UniteLongueur,
    setTexte: (t: string) => void,
    setExacte: (e: Exacte | null) => void
  ) => {
    const cm = enCm(texte, exacte, ancienne);
    if (Number.isNaN(cm)) return;
    const nouveauTexte = texteNombre(depuisCm(cm, nouvelle));
    setTexte(nouveauTexte);
    setExacte({ texte: nouveauTexte, cm });
  };

  const changerUniteLongueur = (nouvelle: UniteLongueur) => {
    convertir(achetee, acheteeExacte, uniteLongueur, nouvelle, setAchetee, setAcheteeExacte);
    convertir(restante, restanteExacte, uniteLongueur, nouvelle, setRestante, setRestanteExacte);
    setUniteLongueur(nouvelle);
  };

  const changerUniteLaize = (nouvelle: UniteLongueur) => {
    convertir(laize, laizeExacte, uniteLaize, nouvelle, setLaize, setLaizeExacte);
    setUniteLaize(nouvelle);
  };

  // Valeurs normalisées, utilisées pour l'aperçu des coûts et pour l'envoi.
  const prixCents = Math.round(lireNombre(prix) * 100);
  const qAchetee = type === "tissu" ? enCm(achetee, acheteeExacte, uniteLongueur) : lireNombre(achetee);
  const qRestanteSaisie = type === "tissu" ? enCm(restante, restanteExacte, uniteLongueur) : lireNombre(restante);
  // En création, le restant est l'achat complet ; le champ n'apparaît qu'ensuite.
  const qRestante = enCreation ? qAchetee : qRestanteSaisie;
  const laizeCm = enCm(laize, laizeExacte, uniteLaize);

  const apercu = { prixPayeCents: prixCents, laizeCm, quantiteAchetee: qAchetee };
  const couts = type === "tissu" && prixCents >= 0 ? coutsTissu(apercu) : null;
  const unitaire = type === "fourniture" && prixCents >= 0 && qAchetee > 0 ? coutUnitaire(apercu) : null;

  const choisirPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fichier = e.target.files?.[0];
    e.target.value = "";
    if (!fichier) return;
    setTeleversement(true);
    setErreur("");
    const resultat = await televerserPhoto(fichier, "materiaux");
    if ("url" in resultat) setPhoto(resultat.url);
    else setErreur(resultat.erreur);
    setTeleversement(false);
  };

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur("");

    if (!nom.trim()) return setErreur("Le nom est requis.");
    if (!Number.isFinite(prixCents) || prixCents < 0) return setErreur("Le prix payé est invalide.");
    if (type === "tissu" && !(laizeCm > 0)) return setErreur("La laize (largeur du tissu) est requise.");
    if (!(qAchetee > 0)) {
      return setErreur(type === "tissu" ? "La longueur achetée est requise." : "La quantité achetée est requise.");
    }
    if (!(qRestante >= 0)) return setErreur("La quantité restante est invalide.");

    setEnregistrement(true);
    const message = await onEnregistrer({
      type,
      nom,
      couleur,
      categorie,
      fournisseur,
      dateAchat: dateAchat || undefined,
      photo: photo || undefined,
      prixPayeCents: prixCents,
      laizeCm: type === "tissu" ? laizeCm : undefined,
      unite: type === "tissu" ? "cm" : uniteFourniture.trim(),
      quantiteAchetee: qAchetee,
      quantiteRestante: qRestante,
      notes,
    });
    setEnregistrement(false);
    if (message) setErreur(message);
  };

  const libelleQuantite = type === "tissu" ? "Longueur achetée" : "Quantité achetée";

  return (
    <form onSubmit={soumettre} className="pb-28">
      {/* Type : modifiable seulement à la création, pour ne pas mêler les unités */}
      {enCreation && (
        <div className="mb-6 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type de matériel">
          {(["tissu", "fourniture"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={type === t}
              onClick={() => setType(t)}
              className={`rounded border py-3 font-titre text-base transition-colors ${
                type === t ? "border-encre bg-encre text-fond" : "border-encre/25 bg-surface text-encre"
              }`}
            >
              {t === "tissu" ? "Tissu" : "Fourniture"}
            </button>
          ))}
        </div>
      )}

      {/* Photo : c'est elle qui permet de reconnaître le tissu d'un coup d'œil */}
      <div className="mb-6">
        {photo ? (
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt={nom || "Photo du matériau"} className="aspect-[4/3] w-full bg-fond object-cover" />
            <div className="absolute bottom-2 right-2 flex gap-2">
              <button
                type="button"
                onClick={() => inputPhoto.current?.click()}
                className="flex items-center gap-2 rounded bg-surface/90 px-3 py-2 text-sm text-encre"
              >
                <Camera className="h-4 w-4" /> Changer
              </button>
              <button
                type="button"
                onClick={() => setPhoto("")}
                aria-label="Retirer la photo"
                className="rounded bg-surface/90 p-2 text-encre"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputPhoto.current?.click()}
            disabled={televersement}
            className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 border-2 border-dashed border-encre/25 bg-surface text-encre/70 disabled:opacity-60"
          >
            {televersement ? (
              <Loader2 className="h-8 w-8 animate-spin" />
            ) : (
              <>
                <Camera className="h-8 w-8" />
                <span>Prendre ou choisir une photo</span>
              </>
            )}
          </button>
        )}
        {/* Sans l'attribut « capture », le téléphone offre l'appareil photo ET la galerie */}
        <input ref={inputPhoto} type="file" accept="image/*" onChange={choisirPhoto} className="hidden" />
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor="nom" className={etiquette}>
            Nom
          </label>
          <input
            id="nom"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            className={champ}
            placeholder={type === "tissu" ? "Ex. Coton renards d'automne" : "Ex. Fermeture éclair 20 cm"}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="couleur" className={etiquette}>
              {type === "tissu" ? "Couleur ou motif" : "Couleur"}
            </label>
            <input id="couleur" value={couleur} onChange={(e) => setCouleur(e.target.value)} className={champ} />
          </div>
          <div>
            <label htmlFor="categorie" className={etiquette}>
              Catégorie
            </label>
            <input
              id="categorie"
              list="categories-materiau"
              value={categorie}
              onChange={(e) => setCategorie(e.target.value)}
              className={champ}
            />
            <datalist id="categories-materiau">
              {(type === "tissu" ? CATEGORIES_TISSU : CATEGORIES_FOURNITURE).map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
        </div>
      </div>

      {/* Achat */}
      <h2 className="mb-4 mt-10 font-titre text-lg text-encre">Achat</h2>
      <div className="space-y-4">
        {type === "tissu" && (
          <div>
            <label htmlFor="laize" className={etiquette}>
              Laize (largeur du tissu)
            </label>
            <div className="flex gap-2">
              <input
                id="laize"
                inputMode="decimal"
                value={laize}
                onChange={(e) => setLaize(e.target.value)}
                className={champAvecUnite}
                placeholder="Ex. 112"
              />
              <select
                aria-label="Unité de la laize"
                value={uniteLaize}
                onChange={(e) => changerUniteLaize(e.target.value as UniteLongueur)}
                className={`${champBase} w-24 flex-none`}
              >
                {UNITES_LONGUEUR.filter((u) => u.valeur === "cm" || u.valeur === "po").map((u) => (
                  <option key={u.valeur} value={u.valeur}>
                    {u.libelle}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div>
          <label htmlFor="achetee" className={etiquette}>
            {libelleQuantite}
          </label>
          <div className="flex gap-2">
            <input
              id="achetee"
              inputMode="decimal"
              value={achetee}
              onChange={(e) => setAchetee(e.target.value)}
              className={champAvecUnite}
              placeholder={type === "tissu" ? "Ex. 1,5" : "Ex. 10"}
            />
            {type === "tissu" ? (
              <select
                aria-label="Unité de longueur"
                value={uniteLongueur}
                onChange={(e) => changerUniteLongueur(e.target.value as UniteLongueur)}
                className={`${champBase} w-24 flex-none`}
              >
                {UNITES_LONGUEUR.map((u) => (
                  <option key={u.valeur} value={u.valeur}>
                    {u.libelle}
                  </option>
                ))}
              </select>
            ) : (
              <>
                <input
                  aria-label="Unité"
                  list="unites-fourniture"
                  value={uniteFourniture}
                  onChange={(e) => setUniteFourniture(e.target.value)}
                  className={`${champBase} w-28 flex-none`}
                />
                <datalist id="unites-fourniture">
                  {UNITES_FOURNITURE.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="prix" className={etiquette}>
            Prix payé, taxes comprises ($)
          </label>
          <input
            id="prix"
            inputMode="decimal"
            value={prix}
            onChange={(e) => setPrix(e.target.value)}
            className={champ}
            placeholder="Ex. 24,99"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="fournisseur" className={etiquette}>
              Fournisseur
            </label>
            <input id="fournisseur" value={fournisseur} onChange={(e) => setFournisseur(e.target.value)} className={champ} />
          </div>
          <div>
            <label htmlFor="date" className={etiquette}>
              Date d&apos;achat
            </label>
            <input id="date" type="date" value={dateAchat} onChange={(e) => setDateAchat(e.target.value)} className={champ} />
          </div>
        </div>
      </div>

      {/* Coût de revient, recalculé à chaque frappe */}
      {(couts || unitaire !== null) && (
        <section aria-label="Coût de revient" className="mt-6 border-l-4 border-safran bg-surface px-4 py-4">
          <h2 className="mb-2 font-titre text-base text-encre">Ce que ça vous coûte</h2>
          {couts ? (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-encre">
              <dt className="text-encre/70">Par mètre (pleine laize)</dt>
              <dd className="text-right">{argent(couts.parMetreLineaire)}</dd>
              <dt className="text-encre/70">Par mètre carré</dt>
              <dd className="text-right">{argent(couts.parM2)}</dd>
              <dt className="text-encre/70">Par cm²</dt>
              <dd className="text-right">{argentFin(couts.parCm2)}</dd>
              <dt className="text-encre/70">Par pouce carré</dt>
              <dd className="text-right">{argentFin(couts.parPo2)}</dd>
              <dt className="text-encre/70">Surface achetée</dt>
              <dd className="text-right">{quantite(couts.surfaceAcheteeM2)} m²</dd>
            </dl>
          ) : (
            <p className="text-sm text-encre">
              {argent(unitaire!)} par {uniteFourniture || "unité"}
            </p>
          )}
        </section>
      )}

      {/* Inventaire : en création, tout l'achat est en stock */}
      {!enCreation && (
        <>
          <h2 className="mb-4 mt-10 font-titre text-lg text-encre">Inventaire</h2>
          <div>
            <label htmlFor="restante" className={etiquette}>
              {type === "tissu" ? "Longueur qui reste" : "Quantité qui reste"}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="restante"
                inputMode="decimal"
                value={restante}
                onChange={(e) => setRestante(e.target.value)}
                className={champAvecUnite}
              />
              <span className="w-24 flex-none text-encre/70">
                {type === "tissu"
                  ? UNITES_LONGUEUR.find((u) => u.valeur === uniteLongueur)?.libelle
                  : uniteFourniture}
              </span>
            </div>
            <p className="mt-2 text-sm text-encre/70">
              Plus tard, les commandes déduiront ce que vous utilisez. D&apos;ici là, ajustez-le à la main.
            </p>
          </div>
        </>
      )}

      <div className="mt-10">
        <label htmlFor="notes" className={etiquette}>
          Notes
        </label>
        <textarea
          id="notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          className={`${champ} resize-none`}
          placeholder="Ex. rétrécit au lavage, sens du motif, à laver avant de couper..."
        />
      </div>

      {erreur && (
        <p role="alert" className="mt-6 border border-erreur bg-erreur/10 px-4 py-2 text-sm text-erreur">
          {erreur}
        </p>
      )}

      {/* Bouton fixé en bas : atteignable au pouce, même au milieu d'un long formulaire */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-encre/10 bg-surface px-4 py-4">
        <div className="mx-auto max-w-2xl">
          <button
            type="submit"
            disabled={enregistrement || televersement}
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
