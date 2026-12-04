// Atelier : carnet de commandes (commandes prises hors du site).
//
// Fichier « pur », sans accès à Supabase : importé par les pages admin et par
// les routes API. Le calcul du matériel à retirer de l'inventaire vit ici, pour
// que l'aperçu affiché et le retrait fait par le serveur soient identiques.

import { Materiau, arrondir } from "@/lib/materiauxCalculs";
import { Patron, nouvelId } from "@/lib/patronsCalculs";
import { placerPieces, quantiteDansUniteDuMateriau } from "@/lib/prixCalculs";

export type StatutAtelier = "recue" | "en_production" | "terminee" | "livree" | "annulee";

export const STATUTS_ATELIER: { valeur: StatutAtelier; libelle: string }[] = [
  { valeur: "recue", libelle: "Reçue" },
  { valeur: "en_production", libelle: "En production" },
  { valeur: "terminee", libelle: "Terminée" },
  { valeur: "livree", libelle: "Remise au client" },
  { valeur: "annulee", libelle: "Annulée" },
];

export const MODES_PAIEMENT = ["Comptant", "Interac", "Carte", "Autre"];

export interface TissuArticle {
  emplacement: string;
  materiauId: string;
  rotationPermise: boolean;
}

export interface ArticleAtelier {
  id: string;
  description: string;
  patronId?: string;
  quantite: number;
  details?: string; // couleurs, personnalisation...
  tissus: TissuArticle[];
  fournitures: Record<string, string>; // id de fourniture du patron -> id du matériau
  prixCents?: number; // prix de la ligne (toutes quantités), peut venir plus tard
}

export interface CommandeAtelier {
  id: string;
  numero: number;
  clientNom: string;
  clientContact?: string;
  dateCommande: string;
  dateSouhaitee?: string;
  articles: ArticleAtelier[];
  statut: StatutAtelier;
  payee: boolean;
  payeeLe?: string;
  modePaiement?: string;
  inventaireDeduit: boolean;
  deduction?: LigneDeduction[];
  notes?: string;
  dateCreation: string;
  dateModification: string;
}

// Ce que le formulaire envoie : le reste (statut, paiement, inventaire) a ses propres gestes.
export type CommandeAtelierSaisie = Pick<
  CommandeAtelier,
  "clientNom" | "clientContact" | "dateCommande" | "dateSouhaitee" | "articles" | "notes"
>;

export interface LigneDeduction {
  materiauId: string;
  nom: string;
  quantite: number;
  unite: string;
}

export function libelleStatut(statut: StatutAtelier): string {
  return STATUTS_ATELIER.find((s) => s.valeur === statut)?.libelle ?? statut;
}

// Total connu de la commande, et vrai si une ligne n'a pas encore de prix.
export function totalCommande(articles: ArticleAtelier[]): { cents: number; incomplet: boolean } {
  return articles.reduce<{ cents: number; incomplet: boolean }>(
    (acc, a) => ({
      cents: acc.cents + (a.prixCents ?? 0),
      incomplet: acc.incomplet || a.prixCents === undefined,
    }),
    { cents: 0, incomplet: false }
  );
}

// Matériel à retirer de l'inventaire pour fabriquer toute la commande : la
// longueur réellement consommée (chutes comprises) pour chaque tissu, et la
// quantité de chaque fourniture, regroupées par matériau.
export function calculerDeduction(
  articles: ArticleAtelier[],
  patrons: Patron[],
  materiaux: Materiau[]
): LigneDeduction[] {
  const parId = new Map(materiaux.map((m) => [m.id, m]));
  const totaux = new Map<string, number>();
  const ajouter = (id: string, q: number) => totaux.set(id, (totaux.get(id) ?? 0) + q);

  for (const article of articles) {
    const patron = patrons.find((p) => p.id === article.patronId);
    if (!patron) continue;

    for (const t of article.tissus) {
      const m = parId.get(t.materiauId);
      if (!m || m.type !== "tissu" || !m.laizeCm) continue;
      const pieces = patron.pieces.filter((p) => (p.tissu || "Extérieur") === t.emplacement);
      const placement = placerPieces(pieces, m.laizeCm, article.quantite, t.rotationPermise);
      ajouter(m.id, placement.longueurCm);
    }

    for (const f of patron.fournitures) {
      const m = parId.get(article.fournitures[f.id] ?? "");
      if (!m || m.type !== "fourniture") continue;
      ajouter(m.id, quantiteDansUniteDuMateriau(f.quantite, f.unite, m.unite).quantite * article.quantite);
    }
  }

  return Array.from(totaux, ([materiauId, quantite]) => {
    const m = parId.get(materiauId)!;
    return { materiauId, nom: m.nom, quantite: arrondir(quantite, 2), unite: m.unite };
  }).filter((l) => l.quantite > 0);
}

// ---------------------------------------------------------------------------
// Validation (API)
// ---------------------------------------------------------------------------

function texte(v: unknown, max: number): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t ? t.slice(0, max) : undefined;
}

function date(v: unknown): string | undefined | null {
  const t = texte(v, 10);
  if (!t) return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validerCommandeAtelier(
  body: unknown
): { ok: true; saisie: CommandeAtelierSaisie } | { ok: false; erreurs: string[] } {
  const b = (body ?? {}) as Record<string, unknown>;
  const erreurs: string[] = [];

  const clientNom = texte(b.clientNom, 120);
  if (!clientNom) erreurs.push("Le nom du client est requis.");

  const dateCommande = date(b.dateCommande);
  if (dateCommande === null) erreurs.push("La date de la commande est invalide.");
  const dateSouhaitee = date(b.dateSouhaitee);
  if (dateSouhaitee === null) erreurs.push("La date souhaitée est invalide.");

  const brutes = Array.isArray(b.articles) ? (b.articles as Record<string, unknown>[]).slice(0, 50) : [];
  const articles: ArticleAtelier[] = [];
  brutes.forEach((a, i) => {
    if (!a || typeof a !== "object") return;
    const description = texte(a.description, 200);
    if (!description) {
      erreurs.push(`Article ${i + 1} : la description est requise.`);
      return;
    }
    const quantite = typeof a.quantite === "number" ? a.quantite : NaN;
    if (!Number.isInteger(quantite) || quantite < 1 || quantite > 999) {
      erreurs.push(`« ${description} » : la quantité doit être un nombre entier d'au moins 1.`);
      return;
    }
    let prixCents: number | undefined;
    if (a.prixCents !== undefined && a.prixCents !== null) {
      if (typeof a.prixCents !== "number" || !Number.isInteger(a.prixCents) || a.prixCents < 0) {
        erreurs.push(`« ${description} » : le prix est invalide.`);
        return;
      }
      prixCents = a.prixCents;
    }
    const patronId = typeof a.patronId === "string" && UUID.test(a.patronId) ? a.patronId : undefined;
    const tissus: TissuArticle[] = Array.isArray(a.tissus)
      ? (a.tissus as Record<string, unknown>[])
          .filter((t) => t && typeof t.materiauId === "string" && UUID.test(t.materiauId as string))
          .slice(0, 20)
          .map((t) => ({
            emplacement: texte(t.emplacement, 40) ?? "Extérieur",
            materiauId: t.materiauId as string,
            rotationPermise: t.rotationPermise !== false,
          }))
      : [];
    const fournitures: Record<string, string> = {};
    if (a.fournitures && typeof a.fournitures === "object") {
      for (const [cle, valeur] of Object.entries(a.fournitures as Record<string, unknown>).slice(0, 50)) {
        if (/^[\w-]{1,64}$/.test(cle) && typeof valeur === "string" && UUID.test(valeur)) fournitures[cle] = valeur;
      }
    }
    articles.push({
      id: typeof a.id === "string" && /^[\w-]{1,64}$/.test(a.id) ? a.id : nouvelId(),
      description,
      patronId,
      quantite,
      details: texte(a.details, 1000),
      tissus: patronId ? tissus : [],
      fournitures: patronId ? fournitures : {},
      prixCents,
    });
  });
  if (articles.length === 0 && erreurs.length === 0) erreurs.push("Ajoutez au moins un article.");

  if (erreurs.length > 0) return { ok: false, erreurs };

  return {
    ok: true,
    saisie: {
      clientNom: clientNom!,
      clientContact: texte(b.clientContact, 200),
      dateCommande: dateCommande ?? new Date().toISOString().slice(0, 10),
      dateSouhaitee: dateSouhaitee ?? undefined,
      articles,
      notes: texte(b.notes, 5000),
    },
  };
}
