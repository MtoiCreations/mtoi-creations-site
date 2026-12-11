# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev      # Start dev server at http://localhost:3000
npm run build    # Production build (also what Netlify runs)
npm run start    # Serve the production build locally
npm run lint     # ESLint (next lint)
npx tsc --noEmit # Type-check without emitting (no separate typecheck script exists)
```

There is no automated test suite (no Jest/Vitest/Playwright config, no `test` script).

## Git workflow

**Do not push after every change.** Every push to `main` triggers a Netlify deploy, and the
free plan only has 300 credits per month. Commit locally, group related commits, and **wait
for the owner's explicit confirmation before any `git push`**. When asked to commit, commit
only; push only when told to ("pousse", "on pousse tout ensemble"). Mention how many commits
are waiting to be pushed when reporting.

Local dev requires a `.env.local` (gitignored). Without `NEXT_PUBLIC_SUPABASE_URL` /
`NEXT_PUBLIC_SUPABASE_ANON_KEY` set, the site still runs but falls back to the static
sample data in `src/data/produits.json` (see below) — useful for UI work but does not
reflect real inventory. Other env vars used across the app: `SUPABASE_SERVICE_ROLE_KEY`,
`ADMIN_PASSWORD`, `RESEND_API_KEY`, `EMAIL_FROM` (sender, `commandes@mtoicreations.com`),
`STRIPE_WEBHOOK_SECRET` (webhook signing key), `ORDERS_NOTIFICATION_EMAIL` (where the owner's order notifications go, defaults to
`mtoicreations@hotmail.com`), `NEXT_PUBLIC_SITE_URL` (`https://mtoicreations.com`; also builds
Stripe's return URLs), `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (only read by
an unused helper), `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
The site's only domain is `mtoicreations.com` (never `.ca`).

`new Stripe(...)` (`src/lib/stripe.ts`) and `new Resend(...)` (module level in several
routes) throw at module load when their key is missing, before any `try/catch` in a handler
runs, so a missing key breaks the whole route rather than just the email or payment step.

## Direction visuelle

`DIRECTION-VISUELLE.md` (racine du dépôt) est le devis de référence pour la palette, la
typographie et les règles de mise en page du site. Il **a préséance sur les choix esthétiques
par défaut** — avant toute intervention visuelle, le lire et l'appliquer plutôt que de
proposer une direction générique.

## Architecture

Next.js 14 App Router + TypeScript + Tailwind, deployed to Netlify (`@netlify/plugin-nextjs`,
`output: "standalone"`). Path alias `@/*` → `./src/*`.

### Product data: Supabase-first with a static fallback

`src/lib/supabase.ts` exports `getProduits()`, the single entry point pages use to read the
catalog. It queries Supabase (`produits`, `variantes`, `accessoires`, `accessoire_variantes`
tables) and assembles full `Produit` objects. If Supabase env vars are missing, the query
errors, or the table is empty, it silently falls back to `src/data/produits.json`.

Two other data sources get merged in:
- `src/data/produitsExtras.json` — keyed by product ID, supplies `dimensions` and `avis`
  (reviews) that don't live in the Supabase schema. Any product, whether from Supabase or
  the fallback file, gets its extras merged in inside `getProduits()`.
- `src/data/categories.ts` — static category/subcategory tree (not in Supabase).

There are effectively two parallel ways to manage products: editing `produits.json` by hand
(documented in `MODIFIER-INFORMATIONS.md` for the non-technical site owner) or using the
`/admin` panel backed by Supabase. Keep both paths' data shape in sync when changing the
`Produit` type in `src/types/index.ts`.

### Orders: Stripe Checkout, stored in Supabase

Card payment through Stripe Checkout is the only payment flow wired to the UI. The manual
Interac flow (`POST /api/commandes`) was removed.

- **Storage**: the `commandes` table in Supabase (RLS enabled and closed; only
  `service_role` has a GRANT). All access goes through `src/lib/commandes.ts`
  (`getCommandes`, `getCommandeById`, `creerCommande`, `mettreAJourStatut`), which uses
  `supabaseAdmin` and maps snake_case columns to the camelCase `Commande` type. `client` and
  `articles` are JSONB. Statuts: `en_attente`, `payee`, `en_production`, `prete`, `expediee`,
  `livree`, `annulee`.
- `/api/checkout` — creates the order in `en_attente`, then a Stripe session
  (`metadata.commande_id`, expires after 31 minutes). It sends no email. If the Stripe session
  cannot be created, the order is set to `annulee`. At most 5 orders per IP per 15 minutes
  (in memory; 429 otherwise; a 409 cart refusal does not count). Before creating an order it
  cancels card orders still `en_attente` after 24 hours (`annulerCommandesEnAttentePerimees`),
  a safety net for a lost `checkout.session.expired`; if a payment then arrives for an
  `annulee` order, the webhook only emails the owner (no status, stock or customer email change).
- `/api/webhooks/stripe` (public, Stripe-signed only, `STRIPE_WEBHOOK_SECRET`) —
  `checkout.session.completed` moves `en_attente` → `payee`, decrements stock through the SQL
  function `decrementer_stock` (`supabase/decrementer-stock.sql`, never below 0) and sends the
  customer and owner emails (`src/lib/courrielsCommande.ts`); `checkout.session.expired` moves
  `en_attente` → `annulee`; `charge.refunded` (full refund only) sets the order to `annulee`
  from any status (`annulerCommande`), found through the Checkout Session of the charge's
  payment intent, and leaves stock untouched. Transitions go through `passerDeStatut` (conditional update), so a
  redelivered event does nothing. The Stripe destination uses the Snapshot payload style.
- `/api/commandes` (GET) and `/api/commandes/[id]` (GET, PATCH) serve the admin UI and require
  the admin bearer token.
- `/api/admin/route.ts` (POST actions `login`, `getCommandes`, `updateStatut`, used by the
  `/admin` dashboard) also goes through `src/lib/commandes.ts`; no route reads
  `data/commandes.json` anymore.
- Marking a card (`paiementStripe`) order `en_attente` → `payee` by hand is refused with 409
  `PAIEMENT_NON_CONFIRME` unless the request sends `forcerPaiement: true`, which both admin
  pages send only after a `window.confirm`. Applies to `/api/admin` and `/api/commandes/[id]`.
- Any customer or catalogue value inserted into an email's HTML must go through
  `echapperHtml` (`src/lib/html.ts`).

### Prices are computed server-side

`/api/checkout` never trusts an amount from the browser. The client sends only identifiers and
choices (`produitId`, `quantite`, `couleur`, `taille`, `varianteId`, `accessoires`) plus
`prixAffiche`/`totalAffiche`, used solely to detect a price change.

- `src/lib/catalogue.ts` reads the products from Supabase for the order, **with no fallback to
  `produits.json`** (an unreachable catalogue gives a 503, not a sale at stale prices).
- `src/lib/tarifs.ts` holds the shipping rule (free from 75 $, otherwise 10 $) and the
  quantity limits; all arithmetic is in integer cents. The shipping rule is still duplicated
  in `panier/page.tsx` and `commande/page.tsx` for display only.
- Any gap (price changed, stock too low, product withdrawn, invalid option, wrong total,
  custom orders closed) returns **409** `{ code: "PANIER_MODIFIE", changements: [...] }`
  without creating an order or a Stripe session. The checkout page applies the changes with
  `useCartStore().appliquerChangements` and shows them for the customer to confirm.
- Stock is validated (quantities of every line of the same product are summed) here and
  decremented by the webhook once the payment is received.
- Order `articles` are stored with the `CartItem` field names (`couleurSelectionnee`,
  `tailleSelectionnee`, `varianteSelectionnee`, `accessoiresSelectionnes`) and a reduced
  product snapshot at the billed price. Orders created before this change use `couleur` /
  `variante`; the admin orders page reads both shapes.

### Atelier (matériel, patrons, prix de revient)

A phone-first admin section replacing the owner's paper notebook; roadmap and the
fabric model in `PLAN-ATELIER.md`. Step 1 (done): `/admin/materiel`, table `materiaux`
(`supabase/atelier-01-materiaux.sql`, RLS closed like `commandes`), server access in
`src/lib/materiaux.ts`, API `/api/admin/materiaux` and `/api/admin/materiaux/[id]`.
Types, unit conversions, cost math and validation live in `src/lib/materiauxCalculs.ts`,
which must stay free of Supabase imports (client pages use it). Fabric is stored as
length in cm at full width (`laize_cm`), prices in integer cents. Photos go through
`src/lib/adminTeleversement.ts`, which shrinks them in the browser (Netlify's 6 MB body
limit) and posts to `/api/admin/upload` with a whitelisted `dossier`.

Step 2 (done): `/admin/patrons` (read-only sheet at `[id]`, form at `nouveau` and
`[id]/modifier`), table `patrons` (`supabase/atelier-02-patrons.sql`; pieces, supplies
and steps are ordered JSONB lists), server access in `src/lib/patrons.ts`, pure types,
validation and math in `src/lib/patronsCalculs.ts`. Piece sizes are stored in cm;
`unite_mesure` is display only. Unit toggles in both forms keep the exact cm value of
the displayed text, so switching units never accumulates rounding. New admin pages
should call APIs through `appelAdmin` (`src/lib/adminApi.ts`).

Step 3 (done): `/admin/calculateur` (`?patron=<id>` preselects). Pure math in
`src/lib/prixCalculs.ts`: `placerPieces` packs pieces in rows across the fabric width
(first-fit decreasing height), so the consumed length includes waste, which the owner
bills; `calculerPrixDeRevient` adds supplies and labour (batch time once the batch size
is reached). The hourly rate lives in `atelier_reglages`
(`supabase/atelier-03-reglages.sql`, `/api/admin/atelier/reglages`), never in the public
`settings` table.

Step 4 (done): `/admin/carnet`, orders taken outside the site, in their own table
`commandes_atelier` (`supabase/atelier-04-carnet.sql`), deliberately separate from the
Stripe `commandes` table. Pure types, validation and `calculerDeduction` in
`src/lib/carnetCalculs.ts`; server access in `src/lib/carnet.ts`; API
`/api/admin/carnet` and `/api/admin/carnet/[id]` (PUT edits, PATCH carries the gestures
`statut`, `deduire`, `restaurer`, `paiement`). Inventory is only ever changed through the
SQL functions `atelier_deduire_inventaire` / `atelier_restaurer_inventaire` (one
transaction each, at most one deduction per order, EXECUTE revoked from PUBLIC); the
server recomputes the deduction itself, the page preview is indicative only.

Step 5 (done): piece drawing. Pure geometry in `src/lib/dessinPatron.ts` (contour from
points that are corners, smooth curve points or fillets of a given radius; symmetric pieces
store only the right half, first and last points on the axis x = 0; seam allowance offset;
fold clipping; `marquagesSvg` builds the SVG markup in cm used by the thumbnail
`ApercuDessin`, the print page and the SVG download). The editor is
`src/components/admin/EditeurDessin.tsx`, opened from `FormulairePatron`. A drawing lives in
`pieces[].dessin` (no SQL change); `validerPatron` validates it and recomputes the piece's
`largeurCm`/`hauteurCm` from it, seam allowance included. Real-size printing on Letter
sheets at `/admin/patrons/[id]/imprimer` (AdminShell nav is `print:hidden`).
`placerPieces` still packs bounding boxes, but returns each drawn piece's `contour` for the
cutting diagram and counts its real area in the waste rate.

### Admin auth

There's no session/cookie auth and no `middleware.ts`, so protection is per route. Every admin
API route (`/api/admin/*`, including `/api/admin/produits`, `/api/admin/upload`,
`/api/admin/variantes`, etc., plus `/api/commandes`, `/api/commandes/[id]` and
`POST /api/settings`) calls the single helper `verifierAdmin(request)` from
`src/lib/adminAuth.ts` and returns 401 when it is false:
```ts
import { verifierAdmin } from "@/lib/adminAuth";

if (!verifierAdmin(request)) {
  return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
}
```
The helper compares the `Authorization: Bearer <password>` header to `ADMIN_PASSWORD` and
**denies access when `ADMIN_PASSWORD` is unset or empty**. It compares in constant time
(SHA-256 + `timingSafeEqual`) and refuses an IP after 10 failures in 15 minutes (in memory, so
per Netlify function instance). Never re-implement the comparison inline. The `/admin` page stores the password client-side (`sessionStorage("adminAuth")`) after
login and attaches it to every request, including the `POST /api/settings` toggle.

Admin pages use their own layout: `src/app/admin/layout.tsx` renders `AdminShell` (section
navigation, "Voir la boutique" link, logout; shown only once logged in). The public header and
footer are hidden under `/admin` by `PublicChrome` in the root `src/app/layout.tsx`. Page roots
under `/admin` use `flex-1` (the shell provides the full-height flex column and the body font).
A login or logout inside a page must call `signalerChangementAuthAdmin()` from
`src/lib/adminSession.ts` so the shell updates without a reload.

Routes that are intentionally public: `GET /api/produits`, `GET /api/settings`,
`POST /api/checkout`, `POST /api/contact`, `POST /api/panier/verifier`,
`POST /api/webhooks/stripe` (Stripe signature required). `/api/contact` has a
honeypot field (`siteWeb`), server-side validation and a 3-per-10-minutes in-memory limit per
IP, and no longer emails the address typed in the form. Any new route must either call `verifierAdmin` or be
added to that list on purpose.

### Images

Product photo uploads go through `/api/admin/upload` to Cloudinary (folder
`mtoi-creations/produits`), which is why `next.config.mjs` only allows
`res.cloudinary.com/dnxvz6afy/**` as a remote image pattern — adding another image host
requires updating that allowlist. Static/manual product photos instead live under
`public/images/...` and are referenced by relative path in `produits.json`.

### Client state (Zustand)

- `src/lib/store.ts` — `useCartStore`, persisted to `localStorage` (cart survives reloads;
  no-ops out on the server via a `noopStorage` shim).
  It also exposes `appliquerChangements`, which resyncs the cart with the discrepancies
  returned by `/api/checkout` (409). The cart stores a full copy of each product, price
  included, with no expiry; `panier/page.tsx` resyncs it on open through
  `POST /api/panier/verifier` (current price and stock from Supabase, no fallback; on 503 the
  cart is left untouched and `/api/checkout` stays the arbiter).
- The header logo is `src/components/AnimatedLogo.tsx` (used by `Header.tsx`); there is no
  intro-animation store anymore.

### Design tokens

`tailwind.config.ts` holds two generations of tokens, both still in use while the redesign
(`SUIVI-VISUEL.md`) is in progress:

- **Current** (`DIRECTION-VISUELLE.md`): colors `encre`, `fond`, `surface`, `safran`,
  `framboise`, `lichen`, plus `erreur` (`#8C2A2A`, form error messages only, never
  decorative); fonts `font-titre` (Bricolage Grotesque) and `font-corps` (Literata).
  Use these for any new or reworked page.
- **Legacy**, still referenced by pages not yet migrated (cart, checkout, confirmation, admin,
  footer, email templates): `primary`, `secondary`, `accent`, `cream`, `text-*`, the
  `bg-sunset` gradients, and the `serif` / `sans` / `display` / `script` fonts.

`SUIVI-VISUEL.md` lists what remains to migrate, session by session, and also tracks the
technical work (Supabase orders, email/domain, Stripe).
