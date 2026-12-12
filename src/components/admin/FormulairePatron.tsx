"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Camera, Loader2, PenTool, Plus, X } from "lucide-react";
import ApercuDessin from "@/components/admin/ApercuDessin";
import EditeurDessin from "@/components/admin/EditeurDessin";
import { DessinPiece, dimensionsDessin } from "@/lib/dessinPatron";
import { televerserPhoto } from "@/lib/adminTeleversement";
import { UNITES_FOURNITURE } from "@/lib/materiauxCalculs";
import {
  EMPLACEMENTS_TISSU,
  OriginePatron,
  Patron,
  PatronSaisie,
  UniteMesure,
  depuisCmMesure,
  nouvelId,
  lireMesure,
} from "@/lib/patronsCalculs";

// Formulaire partagé par « Nouveau patron » et « Modifier le patron ».
// Les nombres sont gardés en texte pendant la saisie (« 1,5 » doit pouvoir
// s'écrire caractère par caractère) et convertis à l'envoi.

const champBase =
  "rounded border border-encre/25 bg-surface px-3 py-2 text-base text-encre focus:outline-none focus:ring-2 focus:ring-framboise";
const champ = `w-full ${champBase}`;
const etiquette = "mb-2 block text-sm text-encre";
const titreSection = "mb-4 mt-10 font-titre text-lg text-encre";
const boutonSecondaire =
  "flex items-center justify-center gap-2 rounded border border-encre/25 bg-surface px-4 py-3 text-base text-encre";

interface PieceForm {
  id: string;
  nom: string;
  largeur: string; // texte affiché, dans l'unité choisie
  hauteur: string;
  // Valeur exacte en cm, mise à jour à la frappe seulement : changer d'unité
  // ne fait que réafficher, sans cumuler d'arrondi (10 cm ne devient pas 10,01).
  largeurCm: number;
  hauteurCm: number;
  quantite: string;
  tissu: string;
  note: string;
  dessin?: DessinPiece;
}

interface FournitureForm {
  id: string;
  nom: string;
  quantite: string;
  unite: string;
  note: string;
}

interface ProduitListe {
  id: string;
  nom: string;
}

interface Props {
  initial?: Patron;
  libelleBouton: string;
  onEnregistrer: (saisie: PatronSaisie) => Promise<string | null>;
}

function enTexte(n: number | undefined): string {
  return n === undefined ? "" : String(n).replace(".", ",");
}

function lireNombre(s: string): number {
  const n = parseFloat(s.replace(",", ".").replace(/\s/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

function deplacer<T>(liste: T[], index: number, sens: -1 | 1): T[] {
  const cible = index + sens;
  if (cible < 0 || cible >= liste.length) return liste;
  const copie = [...liste];
  [copie[index], copie[cible]] = [copie[cible], copie[index]];
  return copie;
}

// Identifiant fixe pour la première ligne d'un formulaire vide : un identifiant
// aléatoire différerait entre le rendu serveur et le navigateur (hydratation).
const pieceVide = (id = nouvelId()): PieceForm => ({
  id,
  nom: "",
  largeur: "",
  hauteur: "",
  largeurCm: NaN,
  hauteurCm: NaN,
  quantite: "1",
  tissu: "Extérieur",
  note: "",
});

const fournitureVide = (): FournitureForm => ({ id: nouvelId(), nom: "", quantite: "1", unite: "unité", note: "" });

export default function FormulairePatron({ initial, libelleBouton, onEnregistrer }: Props) {
  const inputPhoto = useRef<HTMLInputElement>(null);
  const unite0: UniteMesure = initial?.uniteMesure ?? "cm";

  const [nom, setNom] = useState(initial?.nom ?? "");
  const [origine, setOrigine] = useState<OriginePatron>(initial?.origine ?? "cree");
  const [produitId, setProduitId] = useState(initial?.produitId ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [unite, setUnite] = useState<UniteMesure>(unite0);
  const [photos, setPhotos] = useState<string[]>(initial?.photos ?? []);
  const [pieces, setPieces] = useState<PieceForm[]>(
    initial?.pieces.map((p) => ({
      id: p.id,
      nom: p.nom,
      largeur: enTexte(depuisCmMesure(p.largeurCm, unite0)),
      hauteur: enTexte(depuisCmMesure(p.hauteurCm, unite0)),
      largeurCm: p.largeurCm,
      hauteurCm: p.hauteurCm,
      quantite: String(p.quantite),
      tissu: p.tissu,
      note: p.note ?? "",
      dessin: p.dessin,
    })) ?? [pieceVide("piece-1")]
  );
  const [fournitures, setFournitures] = useState<FournitureForm[]>(
    initial?.fournitures.map((f) => ({
      id: f.id,
      nom: f.nom,
      quantite: enTexte(f.quantite),
      unite: f.unite,
      note: f.note ?? "",
    })) ?? []
  );
  const [etapes, setEtapes] = useState(initial?.etapes.length ? initial.etapes : [{ id: "etape-1", texte: "" }]);
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [tempsUnitaire, setTempsUnitaire] = useState(enTexte(initial?.tempsUnitaireMin));
  const [tempsLot, setTempsLot] = useState(enTexte(initial?.tempsLotMin));
  const [tailleLot, setTailleLot] = useState(enTexte(initial?.tailleLot));

  const [produits, setProduits] = useState<ProduitListe[]>([]);
  const [televersement, setTeleversement] = useState(false);
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreur, setErreur] = useState("");
  // Pièce ouverte dans l'éditeur de dessin.
  const [edition, setEdition] = useState<string | null>(null);

  // Produits du site, pour lier le patron au produit qu'il sert à fabriquer.
  useEffect(() => {
    const token = sessionStorage.getItem("adminAuth");
    fetch("/api/admin/produits", { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : []))
      .then((data: ProduitListe[]) => setProduits(Array.isArray(data) ? data : []))
      .catch(() => setProduits([]));
  }, []);

  // Changer d'unité convertit les dimensions déjà saisies.
  const changerUnite = (nouvelle: UniteMesure) => {
    if (nouvelle === unite) return;
    const conv = (texte: string, cm: number) => (Number.isNaN(cm) ? texte : enTexte(depuisCmMesure(cm, nouvelle)));
    setPieces((ps) =>
      ps.map((p) => ({ ...p, largeur: conv(p.largeur, p.largeurCm), hauteur: conv(p.hauteur, p.hauteurCm) }))
    );
    setUnite(nouvelle);
  };

  const majPiece = (id: string, champ: Partial<PieceForm>) =>
    setPieces((ps) => ps.map((p) => (p.id === id ? { ...p, ...champ } : p)));
  // Le dessin fixe les dimensions de la pièce (marge comprise).
  const terminerDessin = (id: string, dessin: DessinPiece, quantite: number) => {
    const { largeurCm, hauteurCm } = dimensionsDessin(dessin);
    majPiece(id, {
      dessin,
      quantite: String(quantite),
      largeurCm,
      hauteurCm,
      largeur: enTexte(depuisCmMesure(largeurCm, unite)),
      hauteur: enTexte(depuisCmMesure(hauteurCm, unite)),
    });
    setEdition(null);
  };

  const retirerDessin = (id: string) => {
    if (window.confirm("Retirer le dessin de cette pièce? Ses dimensions restent, et vous pourrez les modifier à la main.")) {
      majPiece(id, { dessin: undefined });
    }
  };

  const majFourniture = (id: string, champ: Partial<FournitureForm>) =>
    setFournitures((fs) => fs.map((f) => (f.id === id ? { ...f, ...champ } : f)));

  const ajouterPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fichiers = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (fichiers.length === 0) return;
    setTeleversement(true);
    setErreur("");
    for (const fichier of fichiers) {
      const resultat = await televerserPhoto(fichier, "patrons");
      if ("url" in resultat) setPhotos((ps) => [...ps, resultat.url]);
      else setErreur(resultat.erreur);
    }
    setTeleversement(false);
  };

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur("");
    if (!nom.trim()) return setErreur("Le nom du patron est requis.");

    // Une pièce entièrement vide est ignorée ; une pièce commencée doit être complète.
    const piecesRemplies = pieces.filter((p) => p.nom.trim() || p.largeur.trim() || p.hauteur.trim() || p.dessin);
    for (const p of piecesRemplies) {
      const nomP = p.nom.trim() || "Une pièce";
      if (!(p.largeurCm > 0) || !(p.hauteurCm > 0)) {
        return setErreur(`« ${nomP} » : indiquez la largeur et la hauteur.`);
      }
      const q = lireNombre(p.quantite);
      if (!(q >= 1) || !Number.isInteger(q)) return setErreur(`« ${nomP} » : la quantité doit être un nombre entier.`);
    }

    const entier = (s: string) => (s.trim() ? Math.round(lireNombre(s)) : undefined);

    setEnregistrement(true);
    const message = await onEnregistrer({
      nom,
      origine,
      produitId: produitId || undefined,
      description,
      uniteMesure: unite,
      photos,
      pieces: piecesRemplies.map((p, i) => ({
        id: p.id,
        nom: p.nom.trim() || `Pièce ${i + 1}`,
        largeurCm: p.largeurCm,
        hauteurCm: p.hauteurCm,
        quantite: lireNombre(p.quantite),
        tissu: p.tissu.trim() || "Extérieur",
        note: p.note,
        dessin: p.dessin,
      })),
      fournitures: fournitures
        .filter((f) => f.nom.trim())
        .map((f) => ({ id: f.id, nom: f.nom, quantite: lireNombre(f.quantite), unite: f.unite, note: f.note })),
      etapes: etapes.filter((et) => et.texte.trim()),
      notes,
      tempsUnitaireMin: entier(tempsUnitaire),
      tempsLotMin: entier(tempsLot),
      tailleLot: entier(tailleLot),
    });
    setEnregistrement(false);
    if (message) setErreur(message);
  };

  const libelleUnite = unite === "po" ? "po" : "cm";
  const pieceEditee = pieces.find((p) => p.id === edition);

  return (
    <>
      {pieceEditee && (
        <EditeurDessin
          nomPiece={pieceEditee.nom.trim() || "Pièce"}
          unite={unite}
          initial={pieceEditee.dessin}
          largeurCm={pieceEditee.largeurCm}
          hauteurCm={pieceEditee.hauteurCm}
          quantite={Math.round(lireNombre(pieceEditee.quantite)) || 1}
          onTerminer={(d, q) => terminerDessin(pieceEditee.id, d, q)}
          onAnnuler={() => setEdition(null)}
        />
      )}
      <form onSubmit={soumettre} className="pb-28">
        {/* Dessins et photos du patron */}
        <h2 className="mb-4 font-titre text-lg text-encre">Dessins et photos</h2>
        <div className="grid grid-cols-3 gap-2">
          {photos.map((photo, i) => (
            <div key={photo} className="relative aspect-square bg-surface">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt={`Dessin ${i + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => setPhotos((ps) => ps.filter((p) => p !== photo))}
                aria-label={`Retirer le dessin ${i + 1}`}
                className="absolute right-1 top-1 rounded bg-surface/90 p-1 text-encre"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => inputPhoto.current?.click()}
            disabled={televersement}
            className="flex aspect-square flex-col items-center justify-center gap-1 border-2 border-dashed border-encre/25 bg-surface text-sm text-encre/70 disabled:opacity-60"
          >
            {televersement ? <Loader2 className="h-6 w-6 animate-spin" /> : <Camera className="h-6 w-6" />}
            Ajouter
          </button>
        </div>
        <input ref={inputPhoto} type="file" accept="image/*" multiple onChange={ajouterPhotos} className="hidden" />
        <p className="mt-2 text-sm text-encre/70">Photographiez vos dessins papier, ou dessinez chaque pièce plus bas avec « Dessiner la pièce ».</p>

        {/* Identité */}
        <h2 className={titreSection}>Le patron</h2>
        <div className="space-y-4">
          <div>
            <label htmlFor="nom" className={etiquette}>
              Nom
            </label>
            <input id="nom" value={nom} onChange={(e) => setNom(e.target.value)} className={champ} placeholder="Ex. Pochette fidèle" required />
          </div>

          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Origine du patron">
            {([
              ["cree", "Créé par moi"],
              ["achete", "Patron acheté"],
            ] as const).map(([v, libelle]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={origine === v}
                onClick={() => setOrigine(v)}
                className={`rounded border py-3 text-base ${origine === v ? "border-encre bg-encre text-fond" : "border-encre/25 bg-surface text-encre"}`}
              >
                {libelle}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="produit" className={etiquette}>
              Produit du site
            </label>
            <select id="produit" value={produitId} onChange={(e) => setProduitId(e.target.value)} className={champ}>
              <option value="">Aucun pour l&apos;instant</option>
              {produits.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nom}
                </option>
              ))}
              {/* Produit lié, mais absent de la liste (supprimé, ou liste non chargée) */}
              {produitId && !produits.some((p) => p.id === produitId) && <option value={produitId}>{produitId}</option>}
            </select>
          </div>

          <div>
            <label htmlFor="description" className={etiquette}>
              Description
            </label>
            <textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className={`${champ} resize-none`} />
          </div>
        </div>

        {/* Pièces */}
        <div className="mb-4 mt-10 flex items-center justify-between gap-4">
          <h2 className="font-titre text-lg text-encre">Pièces à couper</h2>
          <div className="flex" role="radiogroup" aria-label="Unité des dimensions">
            {(["cm", "po"] as const).map((u) => (
              <button
                key={u}
                type="button"
                role="radio"
                aria-checked={unite === u}
                onClick={() => changerUnite(u)}
                className={`border px-4 py-2 text-sm first:rounded-l last:rounded-r ${unite === u ? "border-encre bg-encre text-fond" : "border-encre/25 bg-surface text-encre"}`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>

        <datalist id="emplacements-tissu">
          {EMPLACEMENTS_TISSU.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>

        <ol className="space-y-4">
          {pieces.map((p, i) => (
            <li key={p.id} className="border border-encre/15 bg-surface p-4">
              <div className="mb-4 flex items-center gap-2">
                <input
                  aria-label={`Nom de la pièce ${i + 1}`}
                  value={p.nom}
                  onChange={(e) => majPiece(p.id, { nom: e.target.value })}
                  className={`min-w-0 flex-1 ${champBase}`}
                  placeholder={`Pièce ${i + 1}, ex. Devant`}
                />
                <button
                  type="button"
                  onClick={() => setPieces((ps) => ps.filter((x) => x.id !== p.id))}
                  aria-label={`Retirer la pièce ${i + 1}`}
                  className="p-2 text-encre/70"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {p.dessin ? (
                <div className="flex gap-4">
                  <button
                    type="button"
                    onClick={() => setEdition(p.id)}
                    aria-label={`Modifier le dessin de la pièce ${i + 1}`}
                    className="flex-none border border-encre/15 bg-fond p-1"
                  >
                    <ApercuDessin dessin={p.dessin} nom={p.nom || `Pièce ${i + 1}`} />
                  </button>
                  <div className="min-w-0 flex-1 text-encre">
                    <p>
                      {p.largeur} × {p.hauteur} {libelleUnite}
                    </p>
                    <p className="text-sm text-encre/70">
                      D&apos;après le dessin{p.dessin.margeCm > 0 ? ", marge comprise" : ""}
                      {p.dessin.surLePli ? " · au pli" : ""}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      <button type="button" onClick={() => setEdition(p.id)} className="text-framboise underline">
                        Modifier le dessin
                      </button>
                      <button type="button" onClick={() => retirerDessin(p.id)} className="text-encre/70 underline">
                        Retirer
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                    <div>
                      <label htmlFor={`l-${p.id}`} className={etiquette}>
                        Largeur ({libelleUnite})
                      </label>
                      <input id={`l-${p.id}`} inputMode="decimal" value={p.largeur} onChange={(e) => majPiece(p.id, { largeur: e.target.value, largeurCm: lireMesure(e.target.value, unite)?.cm ?? NaN })} className={champ} />
                    </div>
                    <span className="pb-2 text-encre/70">×</span>
                    <div>
                      <label htmlFor={`h-${p.id}`} className={etiquette}>
                        Hauteur ({libelleUnite})
                      </label>
                      <input id={`h-${p.id}`} inputMode="decimal" value={p.hauteur} onChange={(e) => majPiece(p.id, { hauteur: e.target.value, hauteurCm: lireMesure(e.target.value, unite)?.cm ?? NaN })} className={champ} />
                    </div>
                  </div>
                  <button type="button" onClick={() => setEdition(p.id)} className={`${boutonSecondaire} mt-4 w-full py-2`}>
                    <PenTool className="h-5 w-5" /> Dessiner la pièce
                  </button>
                </>
              )}
              <div className="mt-4 grid grid-cols-[6rem_1fr] gap-2">
                <div>
                  <label htmlFor={`q-${p.id}`} className={etiquette}>
                    Quantité
                  </label>
                  <input id={`q-${p.id}`} inputMode="numeric" value={p.quantite} onChange={(e) => majPiece(p.id, { quantite: e.target.value })} className={champ} />
                </div>
                <div>
                  <label htmlFor={`t-${p.id}`} className={etiquette}>
                    Dans quel tissu
                  </label>
                  <input id={`t-${p.id}`} list="emplacements-tissu" value={p.tissu} onChange={(e) => majPiece(p.id, { tissu: e.target.value })} className={champ} />
                </div>
              </div>
              <input
                aria-label={`Note de la pièce ${i + 1}`}
                value={p.note}
                onChange={(e) => majPiece(p.id, { note: e.target.value })}
                className={`${champ} mt-4`}
                placeholder="Note : bouton à 3 cm du bord, couper au pli..."
              />
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => setPieces((ps) => [...ps, pieceVide()])} className={`${boutonSecondaire} mt-4 w-full`}>
          <Plus className="h-5 w-5" /> Ajouter une pièce
        </button>

        {/* Fournitures */}
        <h2 className={titreSection}>Fournitures</h2>
        <datalist id="unites-fourniture-patron">
          {UNITES_FOURNITURE.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        {fournitures.length === 0 && <p className="mb-4 text-sm text-encre/70">Fermeture éclair, boutons, élastique...</p>}
        <ul className="space-y-4">
          {fournitures.map((f, i) => (
            <li key={f.id} className="border border-encre/15 bg-surface p-4">
              <div className="flex items-center gap-2">
                <input
                  aria-label={`Fourniture ${i + 1}`}
                  value={f.nom}
                  onChange={(e) => majFourniture(f.id, { nom: e.target.value })}
                  className={`min-w-0 flex-1 ${champBase}`}
                  placeholder="Ex. Fermeture éclair 20 cm"
                />
                <button
                  type="button"
                  onClick={() => setFournitures((fs) => fs.filter((x) => x.id !== f.id))}
                  aria-label={`Retirer la fourniture ${i + 1}`}
                  className="p-2 text-encre/70"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-4 flex gap-2">
                <input
                  aria-label="Quantité"
                  inputMode="decimal"
                  value={f.quantite}
                  onChange={(e) => majFourniture(f.id, { quantite: e.target.value })}
                  className={`w-24 flex-none ${champBase}`}
                />
                <input
                  aria-label="Unité"
                  list="unites-fourniture-patron"
                  value={f.unite}
                  onChange={(e) => majFourniture(f.id, { unite: e.target.value })}
                  className={`min-w-0 flex-1 ${champBase}`}
                />
              </div>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => setFournitures((fs) => [...fs, fournitureVide()])} className={`${boutonSecondaire} mt-4 w-full`}>
          <Plus className="h-5 w-5" /> Ajouter une fourniture
        </button>

        {/* Temps */}
        <h2 className={titreSection}>Temps de fabrication</h2>
        <div className="space-y-4">
          <div>
            <label htmlFor="temps" className={etiquette}>
              Pour en faire une (minutes)
            </label>
            <input id="temps" inputMode="numeric" value={tempsUnitaire} onChange={(e) => setTempsUnitaire(e.target.value)} className={champ} placeholder="Ex. 45" />
          </div>
          <div>
            <span className={etiquette}>En lot (facultatif)</span>
            <div className="flex flex-wrap items-center gap-2 text-encre">
              <input aria-label="Minutes par pièce en lot" inputMode="numeric" value={tempsLot} onChange={(e) => setTempsLot(e.target.value)} className={`w-20 ${champBase}`} />
              <span>min chacune quand j&apos;en fais</span>
              <input aria-label="Nombre de pièces du lot" inputMode="numeric" value={tailleLot} onChange={(e) => setTailleLot(e.target.value)} className={`w-16 ${champBase}`} />
            </div>
          </div>
        </div>

        {/* Procédure */}
        <h2 className={titreSection}>Procédure de montage</h2>
        <ol className="space-y-4">
          {etapes.map((etape, i) => (
            <li key={etape.id} className="flex gap-2">
              <span className="w-6 flex-none pt-2 font-titre text-encre/70">{i + 1}.</span>
              <textarea
                aria-label={`Étape ${i + 1}`}
                value={etape.texte}
                onChange={(e) => setEtapes((es) => es.map((x) => (x.id === etape.id ? { ...x, texte: e.target.value } : x)))}
                rows={2}
                className={`min-w-0 flex-1 resize-y ${champBase}`}
                placeholder={i === 0 ? "Ex. Surfiler les bords du devant" : ""}
              />
              <div className="flex flex-none flex-col">
                <button type="button" onClick={() => setEtapes((es) => deplacer(es, i, -1))} disabled={i === 0} aria-label={`Monter l'étape ${i + 1}`} className="p-1 text-encre/70 disabled:opacity-30">
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => setEtapes((es) => deplacer(es, i, 1))} disabled={i === etapes.length - 1} aria-label={`Descendre l'étape ${i + 1}`} className="p-1 text-encre/70 disabled:opacity-30">
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => setEtapes((es) => es.filter((x) => x.id !== etape.id))} aria-label={`Retirer l'étape ${i + 1}`} className="p-1 text-encre/70">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => setEtapes((es) => [...es, { id: nouvelId(), texte: "" }])} className={`${boutonSecondaire} mt-4 w-full`}>
          <Plus className="h-5 w-5" /> Ajouter une étape
        </button>

        <h2 className={titreSection}>Notes et trucs</h2>
        <textarea
          aria-label="Notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={4}
          className={`${champ} resize-y`}
          placeholder="Ne pas oublier de..., ce qui a mal tourné la dernière fois..."
        />

        {erreur && (
          <p role="alert" className="mt-6 border border-erreur bg-erreur/10 px-4 py-2 text-sm text-erreur">
            {erreur}
          </p>
        )}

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
    </>
  );
}
