# RECON Lot F — ADMIN/AGENT (préceptes D1/D4) — contrat UX/UI v1.1

- **Statut** : **TERMINÉ — GO reçu le 2026-08-11, implémentation + tests + build + i18n verts. Verdict post-lot §6.**
- **Base** : contrat `UX_UI_CONTRACT_V1.1.md` (ordre verrouillé A → G), lots A (`52642b7`), B (`cdae89d`), C (`067daa8`), D (`1b286c1`+`0c1be8f`), conditionnement (`f2df87a`/`f9ec175`) et E (`5b6c2ae`) clôturés.
- **Portée** : Lot F — **ADMIN/AGENT** (R-33, R-34, R-48). Traite exclusivement la tranche frontend (D1 : gates UI ; D4 : backend = autorité — rôle déjà porté par le service Spring/SMP).
- **RECON initiale en lecture seule** : aucun fichier modifié avant le GO (constats vérifiés par relecture directe le 2026-08-11).

---

## 1. Constats vérifiés (état au 2026-08-11)

### R-33 — Actions de configuration sans gate UI (AGENT voit les commandes ADMIN)
- `product-categories.page.ts` : boutons **New** (`openCreateModal`, l.34), **edit** et **delete** (l.109-113) **sans aucun `*ngIf` de rôle** — un AGENT les voit (et échoue au backend). La page importe déjà `AuthSessionService` + `UserContextService`.
- `product-pricing.page.ts` : `[canConfigure]="true"` **en dur** (l.61) — aucun `AuthSessionService` injecté.
- `product-units.page.ts` : `[canConfigure]="true"` **en dur** (l.49) — aucun `AuthSessionService` injecté.
- Routes `products.routes.ts` : déjà gardées par `roleGuard` (Lot D) : create/categories/pricing/units → ADMIN ; fetch/detail/audit → ADMIN+AGENT → **R-33 résiduel = gates UI uniquement**.

### R-34 — `settings` accessibles aux AGENT + reset sans confirmation
- `settings.routes.ts` : routes `''` (settings.page) et `printer` (printer-settings.page) **sans `roleGuard`** (company/stamp/scanner/system déjà `roleGuard(['ADMIN'])`).
- `settings.page.ts` : bouton « Relancer l'installation » → `resetSetup()` (clear localStorage + navigate `/setup`) **sans confirmation** — action destructive sans avertissement (P-A1).
- `ConfirmModalComponent` disponible (tone danger, confirm/cancel, utilisé ailleurs) — aucun autre composant à étendre (minimalité).
- i18n : `settings.reset_setup_btn` existe ; **aucune clé de confirmation** (`reset_confirm_title`/`reset_confirm_msg` **ABSENTES** des 3 locales).

### R-48 — Défaut ADMIN + code mort SalesContext
- `stock-location-detail.page.ts:422` : `readonly isAdmin = computed(() => (this.session.role() ?? 'ADMIN') === 'ADMIN')` — **défaut `?? 'ADMIN'`** : rôle null ou absent → traité ADMIN (les guards de route sont la vraie barrière ; défaut déprécié par le contrat).
- `sales-context.service.ts` + `sales-context.model.ts` + `sales-context.service.spec.ts` : **code mort** — le service (HTTP GET `/sales/stock-location`) n'est référencé nulle part ailleurs dans le front (recherche complète : seule référence = son propre spec).

---

## 2. Périmètre proposé (code minimal, discipline P-A4)

1. **R-48** — `stock-location-detail.page.ts` : `isAdmin = computed(() => this.session.role() === 'ADMIN')` (défaut supprimé) ; suppression des 3 fichiers `sales-context.*` (service, modèle, spec).
2. **R-34** — `settings.routes.ts` : `roleGuard(['ADMIN'])` sur routes `''` et `printer` ; `settings.page.ts` : bouton reset → `ConfirmModalComponent` (danger, `reset_confirm_*`, confirmLabel `reset_setup_btn`) → `confirmResetSetup()` (ferme la modale + `resetSetup()` conservé).
3. **R-33** — `product-categories.page.ts` : `*ngIf="isAdmin()"` sur New/edit/delete ; `product-pricing.page.ts` / `product-units.page.ts` : `readonly isAdmin = computed(() => this.session.role() === 'ADMIN')` + `[canConfigure]="isAdmin()"` (+ import `computed`/`AuthSessionService`).
4. **i18n** — clés ajoutées (fr/en/ar) : `settings.reset_confirm_title`, `settings.reset_confirm_msg` (après `reset_setup_btn`). Édits **chirurgiques** sur les JSON WT → staging sélectif au commit.

## 3. Hors périmètre (documenté, non traité)
- `rolePersona` (UserContextService) non réutilisé pour les gates (session.role suffit, minimalité) — déjà présent dans product-categories.page.ts, conservé intact.
- Backend SMP : rôles/endpoints **inchangés** (P-A3, D4 — autorité déjà en place).
- R-17/R-18/R-20/R-22/R-23 : attribués au lot E, traités en L-D → non repris.
- `window.confirm` d'archivage produit (`product-detail.page.ts:524`) → Lot G.
- R-13 (unité « metre », wizard) : résiduel du lot D — toujours ouvert, différé (WT `product-create.page.ts:369`).
- Chantier financier R-07/R-08 : exclu par garde-fou contractuel §3.

## 4. Tests obligatoires (§5 contrat)
- Composants : `isAdmin` 3 états (null→false, ADMIN→true, AGENT→false) sur stock-location-detail (spec étendue, param `createPage(sessionRole)`) et les 3 pages produits (3 specs nouveaux) ; settings : bouton reset sans confirmation → rien ; `confirmResetSetup()` → modale fermée + `clear` + navigate `/setup` (mock Router).
- Routes : pack.guard.spec.ts existant (non modifié) — vérification des 2 guards settings par revue manuelle (pas de spec de routes settings).
- i18n : clés du lot dans fr/en/ar (script i18n-check).
- Régression : suite front complète + `npm run build` OK ; **backend inchangé**.

## 5. Impacts delta utilisateur (WT non commité)
- `fr/en/ar.json` (2 clés × 3) — 3 des 16 fichiers WT → **staging sélectif** (précédent : lot E, patch `make-json-lotf-patch.ps1`).

## Verdict requis
GO (ou amendements) sur : périmètre §2, modale reset (R-34), gates UI (R-33), suppression code mort + défaut ADMIN (R-48), clés i18n. L'implémentation suit l'ordre §2 → tests §4 → RECON post-lot → commit ciblé.

---

## 6. Verdict post-lot (2026-08-11)

**GO reçu** → implémentation complète conformément au périmètre §2.

### Validations
- **Tests front** : tests ciblés 5 specs → **24 SUCCESS** ; suite complète `npx ng test` (ChromeHeadless) → **334 SUCCESS** (321 avant lot + **13 nouveaux**).
- **Build** : `npx ng build` → OK (69.6 s).
- **i18n** : script i18n-check → 383 clés utilisées / **0 manquante** ; `reset_confirm_title`/`reset_confirm_msg` vérifiées présentes dans fr/en/ar (conversion JSON + lecture index).
- **Backend** : **inchangé** (Lot F = frontend uniquement). Delta utilisateur backend intact.

### Écarts constatés en implémentation (tous corrigés)
- Spec stock-location-detail : double `createPage()` dans un même `it` → `Cannot configure the test module when the test module has already been instantiated` → test splité en 2 `it` (ADMIN seul / AGENT seul).
- settings.page.spec : `confirmResetSetup()` navigue → mock `Router.navigate` (`Promise.resolve(true)`) requis.
- `make-json-lotf-patch.ps1` : assertions de contexte (reset_setup_btn + kpi_modules HEAD≡WT) avant `git apply --cached --recount` — 3 hunks/6 lignes validés JSON par `git show :`.

### Points restants (hors périmètre, documentés)
- `window.confirm` d'archivage produit → Lot G.
- R-13 (unité « metre ») → lot futur (WT `product-create.page.ts`).
- Chantier financier R-07/R-08 → garde-fou contractuel.

### Commit
Commit ciblé Lot F avec **staging sélectif** (hunks WT des 3 JSON exclus — 2 clés par fichier uniquement), suivant le précédent du lot E.
