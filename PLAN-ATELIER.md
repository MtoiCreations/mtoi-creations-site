# Plan de l'atelier (section admin)

Remplacer le cahier papier par une section de l'admin, pensée d'abord pour le
téléphone : matériel et inventaire, patrons, prix de revient, commandes hors ligne.

**Pourquoi dans l'admin plutôt qu'une application à part** : même mot de passe
(`verifierAdmin`), même base Supabase, téléversement Cloudinary déjà en place, et les
commandes manuelles pourront rejoindre la liste des commandes en ligne.

## Étapes

1. **Matériel et inventaire** — *fait (4 décembre 2026)*. `/admin/materiel`.
2. **Patrons** — pièces (dimensions, quantité, tissu principal ou doublure),
   fournitures nécessaires, procédure de montage et notes, photos des dessins papier.
   Un patron peut être lié à un produit du site.
3. **Calculateur de prix** — produit + tissu choisi → coût du matériel (consommation
   réelle, chutes comprises), temps × taux horaire (temps réduit en lot), prix suggéré.
4. **Commandes manuelles et ventes** — dans la table `commandes`, avec une source
   « manuelle »; statuts jusqu'à « Payée »; déduction de l'inventaire au passage en
   production.
5. **Dessin de patrons dans l'application** (phase 2).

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

## Questions ouvertes (à trancher avant l'étape 3)

- Facturer au client le tissu utilisé seulement, ou aussi les chutes? (Proposé : les chutes.)
- Un taux horaire unique, ou par produit?
- La session admin est gardée dans `sessionStorage` : sur téléphone, fermer l'onglet
  redemande le mot de passe. À revoir si c'est trop contraignant au quotidien.
- La barre de navigation admin prend trois lignes sur téléphone : à compacter quand
  les sections Patrons et Atelier s'ajouteront.
