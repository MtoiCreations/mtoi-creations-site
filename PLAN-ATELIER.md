# Plan de l'atelier (section admin)

Remplacer le cahier papier par une section de l'admin, pensée d'abord pour le
téléphone : matériel et inventaire, patrons, prix de revient, commandes hors ligne.

**Pourquoi dans l'admin plutôt qu'une application à part** : même mot de passe
(`verifierAdmin`), même base Supabase, téléversement Cloudinary déjà en place, et les
commandes manuelles pourront rejoindre la liste des commandes en ligne.

## Étapes

1. **Matériel et inventaire** — *fait (4 décembre 2026)*. `/admin/materiel`.
2. **Patrons** — *fait (4 décembre 2026)*. `/admin/patrons` : pièces (dimensions en cm
   ou en pouces, quantité, emplacement de tissu : Extérieur, Doublure...), fournitures,
   temps de fabrication (à l'unité et en lot), procédure de montage à cocher pendant la
   couture, notes, photos des dessins papier. Un patron peut être lié à un produit du site.
3. **Calculateur de prix** — *fait (4 décembre 2026)*. `/admin/calculateur` (bouton
   « Calculer le prix » sur la fiche d'un patron) : un tissu de l'inventaire par
   emplacement, quantité fabriquée à la fois, placement des pièces en rangées sur la
   laize (schéma affiché), fournitures associées à l'inventaire, temps × taux horaire,
   coût de revient et prix suggéré (arrondi au dollar supérieur), comparé au prix du
   site. Taux horaire dans `atelier_reglages` (`supabase/atelier-03-reglages.sql`).
4. **Carnet de commandes et ventes** — *fait (4 décembre 2026)*. `/admin/carnet`, table
   `commandes_atelier` (`supabase/atelier-04-carnet.sql`), **distincte** de `commandes` :
   une commande en ligne exige une adresse, un paiement Stripe et des courriels
   automatiques, ce qu'une commande du cahier n'a pas. Étapes Reçue → En production →
   Terminée → Remise au client (ou Annulée); paiement indépendant (date, mode). Articles
   liés ou non à un patron, tissus choisis en photo, prix suggéré, prix pouvant venir plus
   tard. En commençant la fabrication, le matériel (chutes comprises) est retiré de
   l'inventaire par une fonction SQL, en une transaction, au plus une fois; il peut être
   remis si la commande est annulée avant la coupe. Sommaire des ventes : carnet (à la
   date du paiement) + site (commandes ni en attente ni annulées).
5. **Dessin des pièces** — *fait (4 décembre 2026)*. Bouton « Dessiner la pièce » dans le
   formulaire d'un patron : éditeur plein écran au doigt (`EditeurDessin`). On part d'un
   rectangle, d'un rectangle aux coins arrondis ou d'un ovale, symétrique ou non (on
   dessine alors la moitié droite, l'autre suit en miroir). Chaque point est une pointe,
   une courbe ou un coin arrondi d'un rayon donné; on le glisse (aimanté à la grille) ou
   on tape sa position exacte; un « + » entre deux points en ajoute un. Marge de couture
   ajoutée automatiquement, crans, droit fil, coupe au pli, annuler et rétablir. Le
   dessin est gardé dans la pièce (`pieces[].dessin`, JSONB, aucun script SQL) et fixe
   ses dimensions, marge comprise, recalculées par le serveur. Impression à taille réelle
   sur feuilles Lettre (`/admin/patrons/[id]/imprimer`) : page de garde avec carré
   témoin de 5 cm et plan d'assemblage, grandes pièces en tuiles A1, A2...; téléchargement
   SVG par pièce. Le calculateur place toujours la boîte de chaque pièce, mais le schéma
   montre sa vraie forme et le taux de chute compte sa vraie surface.

## Modèle du tissu

Le tissu est suivi en **longueur de rouleau à pleine laize**, en cm, et non en surface.
On ne peut pas utiliser une bande trop étroite pour une autre pièce : la longueur
coupée est consommée en entier. Exemple : sur une laize de 100 cm, des pièces de
24 cm de large n'entrent que 4 fois, et non 4,17. L'étape 3 calculera le placement
(pièces par rangée → rangées → longueur consommée) à partir des dimensions des pièces
du patron.

Une ligne de `materiaux` = un achat. Un même tissu racheté à un autre prix est une
nouvelle ligne, pour garder un coût de revient exact.

## Mise en service de l'étape 1

Exécuter une fois `supabase/atelier-01-materiaux.sql` dans Supabase (SQL Editor).
Tant que la table n'existe pas, `/admin/materiel` l'explique au lieu d'une erreur.

## Décisions de la propriétaire (4 décembre 2026)

- **Les chutes sont facturées** : le coût du tissu d'un produit est celui de la longueur
  réellement consommée selon le placement, pas seulement la surface des pièces.
- **Un seul taux horaire**, 15 $/h au départ, modifiable par elle dans l'admin. Il ne
  doit pas aller dans la table `settings` : `GET /api/settings` est public.

## Questions ouvertes

- Ventes du site : comptées dès qu'une commande n'est ni en attente ni annulée. Depuis le
  webhook Stripe (décembre 2026), une commande reste « en_attente » jusqu'au paiement et
  passe à « annulee » si elle est abandonnée ou remboursée : le total est donc exact.

- Une pièce coupée seule consomme toute la largeur de la rangée : pour une pochette
  à l'unité, la chute peut dépasser 50 %. La bande restante n'est pas suivie comme
  retaille. À revoir si la propriétaire veut réutiliser ses retailles dans le calcul.

- La session admin est gardée dans `sessionStorage` : sur téléphone, fermer l'onglet
  redemande le mot de passe. À revoir si c'est trop contraignant au quotidien.
- Dessin : les pièces sont placées par leur boîte (rectangle). Imbriquer les formes
  (une courbe dans le creux d'une autre) économiserait du tissu, mais c'est un autre
  problème; la couturière fait souvent mieux à la main que l'estimation.
- Dessin : une marge de couture plus grande que le rayon d'une courbe rentrante peut
  former une petite boucle sur la ligne de coupe. Sans effet pour des marges usuelles.
- Impression : sur iPhone, l'impression AirPrint peut réduire la page; le carré témoin
  le révèle. Le téléchargement SVG, ouvert sur un ordinateur, est l'autre voie.
- Photos par étape de la procédure : pas encore offertes (les photos sont au niveau
  du patron).
