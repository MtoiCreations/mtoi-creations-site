# Plan : webhook Stripe

Tâche Odoo 02 (TA-06838). À approuver par Marie (tâche 01, TA-06854) avant
d'écrire le code.

## Le problème aujourd'hui

`/api/checkout` enregistre la commande avec le statut `payee` et envoie les
deux courriels (cliente et propriétaire) **avant** que la cliente paie. Si elle
ferme la page Stripe sans payer, il reste :

- une fausse commande « payée » dans l'admin ;
- un courriel « Paiement confirmé ! » envoyé à la cliente ;
- un courriel « Nouvelle commande payée » envoyé à Marie.

Le stock n'est jamais décrémenté, payé ou pas.

## Ce qui change

### 1. Nouvelle route `POST /api/webhooks/stripe`
Stripe l'appelle lui-même après chaque paiement. Elle est publique, mais
n'accepte que les messages signés par Stripe (vérification avec
`STRIPE_WEBHOOK_SECRET`) ; tout le reste reçoit un 400.

Elle traite deux événements :

| Événement Stripe | Effet |
|---|---|
| `checkout.session.completed` (paiement reçu) | La commande passe de `en_attente` à `payee`, le stock baisse, les deux courriels partent. |
| `checkout.session.expired` (page abandonnée) | La commande passe de `en_attente` à `annulee`. Aucun courriel. |

Stripe peut envoyer le même événement deux fois. Le passage de statut ne se
fait que si la commande est encore `en_attente` : un deuxième envoi ne fait
donc rien (pas de double courriel, pas de double baisse de stock).

### 2. `/api/checkout` modifié
- La commande est créée en `en_attente` (et non plus `payee`).
- Plus aucun courriel envoyé à ce moment.
- La session Stripe expire après 30 minutes (minimum permis par Stripe) :
  une page abandonnée devient une commande `annulee` dans la demi-heure.

### 3. Baisse du stock
- Seulement pour les produits en stock (pas les produits « sur commande »).
- Faite dans Supabase par une petite fonction SQL qui retire la quantité en une
  seule opération, sans descendre sous zéro. Deux paiements simultanés ne
  peuvent donc pas « voir » le même stock.
- Claude fournit le SQL ; il faut l'exécuter une fois dans l'éditeur SQL de
  Supabase (avec le `GRANT` à `service_role`, comme pour les autres tables).

### 4. Courriels
Même contenu qu'aujourd'hui, mais envoyés depuis le webhook, donc seulement
quand l'argent est reçu. Les données de la cliente y sont échappées (voir la
tâche « Échapper les données client »).

## Ordre de mise en ligne (deux push)

1. **Push A** : la route du webhook et la fonction de stock. Le site continue de
   fonctionner comme avant ; la route ne reçoit encore rien.
2. **Marie** (tâche 03) : exécuter le SQL dans Supabase, créer le point de
   terminaison dans Stripe (Développeurs, Webhooks) vers
   `https://mtoicreations.com/api/webhooks/stripe` avec les deux événements, puis
   copier la clé de signature dans Netlify sous `STRIPE_WEBHOOK_SECRET`.
3. Vérification : envoyer un événement d'essai depuis Stripe et lire le journal
   de la fonction dans Netlify.
4. **Push B** : la modification de `/api/checkout`. À partir de là, les
   commandes partent en attente et seul le webhook les marque payées.
5. **Marie** (tâche 05) : supprimer dans Supabase les fausses commandes
   `payee` créées avant le push B.

Faire le push B avant que le webhook soit configuré laisserait toutes les
commandes en attente, sans aucun courriel : d'où cet ordre.

## Ce qui n'est pas inclus
- Remboursements (`charge.refunded`) : tâche séparée.
- Limitation du nombre d'appels à `/api/checkout` : tâche 04, juste après.
- Restriction du bouton « Marquer payée » : tâche séparée, faite en parallèle.

## Question pour Marie
Le compte Stripe a-t-il des clés de test (`sk_test_…`) ? Si oui, on peut tout
essayer en mode test avant la production. Sinon, l'essai final se fait avec un
vrai petit achat, remboursé ensuite depuis Stripe.
