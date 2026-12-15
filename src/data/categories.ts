import { Categorie } from "@/types";

export const categories: Categorie[] = [
  {
    id: "hygiene-feminine",
    nom: "Hygiène féminine",
    slug: "hygiene-feminine",
    description: "Des créations pensées pour accompagner les femmes au quotidien avec élégance et praticité.",
    image: "/images/Categories/hygiene-feminine.png",
    sousCategories: [
      {
        id: "pochette-menstruelle",
        nom: "Pochette menstruelle",
        slug: "pochette-menstruelle",
        categorieParentId: "hygiene-feminine",
      },
    ],
  },
  {
    id: "soins-confort",
    nom: "Soins et Confort",
    slug: "soins-confort",
    description: "Des accessoires artisanaux pour prendre soin de vous et vous offrir un moment de détente.",
    image: "/images/Categories/soin-et-confort.png",
    sousCategories: [
      {
        id: "sac-magique",
        nom: "Sac magique",
        slug: "sac-magique",
        categorieParentId: "soins-confort",
      },
    ],
  },
];

// Sous-catégories proposées dans la navigation : une sous-catégorie seule dans sa
// catégorie n'ajoute qu'un clic (elle contient les mêmes produits), on ne l'affiche
// qu'à partir de deux. Les données restent intactes pour l'admin et les produits.
export function sousCategoriesVisibles(cat: Categorie): NonNullable<Categorie["sousCategories"]> {
  const sousCats = cat.sousCategories ?? [];
  return sousCats.length >= 2 ? sousCats : [];
}

export function getCategorieBySlug(slug: string): Categorie | undefined {
  return categories.find((cat) => cat.slug === slug);
}

export function getSousCategorieBySlug(slug: string): { sousCategorie: NonNullable<Categorie["sousCategories"]>[0]; parent: Categorie } | undefined {
  for (const cat of categories) {
    const sousCat = cat.sousCategories?.find((sc) => sc.slug === slug);
    if (sousCat) {
      return { sousCategorie: sousCat, parent: cat };
    }
  }
  return undefined;
}
