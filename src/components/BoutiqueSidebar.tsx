import Link from "next/link";
import { Folder, FolderOpen } from "lucide-react";
import { categories, sousCategoriesVisibles } from "@/data/categories";
import type { Produit } from "@/types";

interface BoutiqueSidebarProps {
  produits: Produit[];
  categorieActive?: string; // slug de la catégorie courante
  sousCategorieActive?: string; // slug de la sous-catégorie courante
}

const memeNom = (a?: string, b?: string) =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase();

// Classement par dossiers : catégories et sous-catégories, avec le nombre de produits.
// Colonne de gauche à partir de lg; en dessous, les mêmes liens en pastilles au-dessus de la grille.
export default function BoutiqueSidebar({
  produits,
  categorieActive,
  sousCategorieActive,
}: BoutiqueSidebarProps) {
  const compteCategorie = (nom: string) =>
    produits.filter((p) => memeNom(p.categorie, nom)).length;
  const compteSousCategorie = (catNom: string, sousNom: string) =>
    produits.filter(
      (p) => memeNom(p.categorie, catNom) && memeNom(p.sousCategorie, sousNom)
    ).length;

  const toutActif = !categorieActive;

  return (
    <>
      {/* Mobile et tablette : pastilles */}
      <nav aria-label="Catégories" className="mb-10 flex flex-wrap gap-4 lg:hidden">
        <Link
          href="/boutique"
          aria-current={toutActif ? "page" : undefined}
          className={`rounded-[4px] px-4 py-2 font-titre text-sm transition-colors ${
            toutActif
              ? "bg-safran text-encre"
              : "border border-lichen/30 bg-lichen/10 text-lichen hover:bg-lichen/20"
          }`}
        >
          Tous
        </Link>
        {categories.map((cat) => {
          const active = cat.slug === categorieActive;
          return (
            <Link
              key={cat.id}
              href={`/boutique/${cat.slug}`}
              aria-current={active && !sousCategorieActive ? "page" : undefined}
              className={`rounded-[4px] px-4 py-2 font-titre text-sm transition-colors ${
                active
                  ? "bg-safran text-encre"
                  : "border border-lichen/30 bg-lichen/10 text-lichen hover:bg-lichen/20"
              }`}
            >
              {cat.nom}
            </Link>
          );
        })}
      </nav>

      {/* Ordinateur : arborescence en dossiers */}
      <nav aria-label="Catégories" className="hidden lg:block">
        <div className="sticky top-24">
          <p className="mb-4 font-titre text-sm text-encre/70">Classement</p>
          <ul className="space-y-2">
            <li>
              <Link
                href="/boutique"
                aria-current={toutActif ? "page" : undefined}
                className={`flex items-center gap-2 rounded-[4px] px-2 py-2 font-titre text-[15px] transition-colors ${
                  toutActif
                    ? "bg-safran text-encre"
                    : "text-encre/80 hover:bg-lichen/10 hover:text-framboise"
                }`}
              >
                <FolderOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="flex-1">Toutes les créations</span>
                <span className="text-sm text-encre/60">{produits.length}</span>
              </Link>
            </li>
            {categories.map((cat) => {
              const ouverte = cat.slug === categorieActive;
              const Icone = ouverte ? FolderOpen : Folder;
              const catSeule = ouverte && !sousCategorieActive;
              return (
                <li key={cat.id}>
                  <Link
                    href={`/boutique/${cat.slug}`}
                    aria-current={catSeule ? "page" : undefined}
                    className={`flex items-center gap-2 rounded-[4px] px-2 py-2 font-titre text-[15px] transition-colors ${
                      catSeule
                        ? "bg-safran text-encre"
                        : ouverte
                          ? "text-encre hover:text-framboise"
                          : "text-encre/80 hover:bg-lichen/10 hover:text-framboise"
                    }`}
                  >
                    <Icone className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="flex-1">{cat.nom}</span>
                    <span className="text-sm text-encre/60">
                      {compteCategorie(cat.nom)}
                    </span>
                  </Link>
                  {ouverte && sousCategoriesVisibles(cat).length > 0 && (
                    <ul className="ml-[18px] mt-2 space-y-2 border-l border-encre/15 pl-2">
                      {sousCategoriesVisibles(cat).map((sousCat) => {
                        const sousActive = sousCat.slug === sousCategorieActive;
                        return (
                          <li key={sousCat.id}>
                            <Link
                              href={`/boutique/${cat.slug}/${sousCat.slug}`}
                              aria-current={sousActive ? "page" : undefined}
                              className={`flex items-center gap-2 rounded-[4px] px-2 py-2 font-titre text-sm transition-colors ${
                                sousActive
                                  ? "bg-safran text-encre"
                                  : "text-encre/80 hover:bg-lichen/10 hover:text-framboise"
                              }`}
                            >
                              <span className="flex-1">{sousCat.nom}</span>
                              <span className="text-encre/60">
                                {compteSousCategorie(cat.nom, sousCat.nom)}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </nav>
    </>
  );
}
