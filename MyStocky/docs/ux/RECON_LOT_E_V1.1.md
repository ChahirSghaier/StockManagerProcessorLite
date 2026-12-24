# RECON Lot E — Actions / états / feedback (contrat UX/UI v1.1)

- **Statut** : **TERMINÉ — GO reçu le 2026-08-11, implémentation + tests + build + i18n verts. Verdict post-lot §6.**
- **Base** : contrat `UX_UI_CONTRACT_V1.1.md` (ordre verrouillé A → G), lots A (`52642b7`), B (`cdae89d`), C (`067daa8`), D (`1b286c1`+`0c1be8f`) et lot dédié conditionnement (`f2df87a`/`f9ec175`) clôturés.
- **Portée** : Lot E — **Actions / états / feedback** (R-15, R-16, R-31, R-32, R-35, R-38). R-17, R-18, R-20, R-22, R-23 (aussi attribués au lot E) ont déjà été traités dans L-D → non repris.
- **RECON initiale en lecture seule** : aucun fichier modifié avant le GO (constats vérifiés par relecture directe le 2026-08-11).

---

## 1. Constats vérifiés (état au 2026-08-11)

### R-15 — Archivage d'emplacement sans confirmation
- `stock-location-config.page.ts:126-132` : bouton `Archiver` cliquable dès `canArchive()` → `archiveLocation()` (lignes 348-373) **sans aucune modale de confirmation**.
- La clé i18n **`stock.location_config.archive_confirm` EXISTE déjà** (fr : « Archiver cet emplacement ? ») — inutilisée.
- `ConfirmModalComponent` disponible (utilisé par `count.page.ts` et `inventory-session-review.page.ts` ; `tone="danger"`, `processing`).
- Backend = autorité : le code gère déjà 409 (`archive_conflict`) quand stock/mouvements présents (commentaire ligne 364).

### R-16 — `canArchive()` ignore les enfants
- `stock-location-config.page.ts:389-395` : `canArchive() = location.configured && totalQuantity <= 0` — **`childrenCount` jamais vérifié** alors qu'il est affiché (ligne 97).
- Conséquence : un parent avec enfants présente le bouton Archivage sans avertissement.
- Fix front (P-A3 : le backend reste l'autorité ; si le backend refuse, 409 déjà mappé) : **action absente si enfants** (D1) + confirmation avec conséquence.

### R-31 — Sauvegarde réussie sans feedback (4 écrans)
| Écran | Lignes | Comportement |
| --- | --- | --- |
| `product-create.page.ts` (création produit) | 624-632 | navigate / `resetDraft` **en silence**. ⚠ **fichier WT utilisateur** |
| `product-pricing-config.component.ts` | 257-261 | `pricingSaved.emit` + `editing=false` — aucun feedback. Spec existante |
| `product-unit-config.component.ts` | ~455+ | `navigate` après save — aucun feedback. Spec existante (lot conditionnement) |
| `user-detail.page.ts` | 341-344, 376-379, 409-412 | `saveUser` / `resetPassword` / `toggleStatus` : `user.set` + reset — **aucun feedback ×3**. Pas de `ToastService` injecté |

- **Aucune clé de succès n'existe** : `products.create.success`, `products.pricing_config.save_success`, `products.unit_config.save_success`, `users.detail.save_success`, `users.detail.password_reset_success`, `users.detail.status_change_success` → **ABSENTES** des 3 locales. ⚠ **fr/en/ar.json sont des fichiers WT utilisateur**.

### R-32 — Détail produit : page blanche si `productId` manquant
- `product-detail.page.ts:375-383` : `ngOnInit` → `if (!productId) return;` → template rend header + skeleton sans contenu, aucun message, aucune action. `retry()` (385-391) inopérant sans id.
- Clés `products.detail.not_found_title` / `not_found_desc` : **ABSENTES** → à créer.

### R-35 — Cachet numérique : auto-save destructeur + reset sans confirmation
- `digital-stamp-config.component.ts:208-211` : `onInput()` → debounce 300 ms → `sync()` → `setConfig` **persiste localStorage à chaque frappe**.
- Sélecteurs/checkbox persistaient immédiatement (`(change)="sync()"` lignes 102, 112, 128, 132).
- Bouton « Sauvegarder » (ligne 160, `save()` 226-228) **redondant** (réécrit le même config).
- « Réinitialiser » (ligne 159, `reset()` 230-233) : `resetConfig()` **persiste immédiatement la valeur par défaut sans confirmation**.
- **Aucun dirty state** : rien n'indique que des modifications sont en cours/non sauvegardées.
- `previewHtml()` (213-215) lit le config **persisté** (`generateStampHtml()` → `getConfig()`, service lignes 60-61) → l'aperçu suit le draft seulement après persistance.
- Service : `generateStampHtml()` signée sans paramètre (surcharge additive possible : `generateStampHtml(config = this.getConfig())`).

### R-38 — Annulation inventaire : `prompt()` natif ; bouton comptage toujours actif
- `inventory-session-review.page.ts:201` : `prompt(...)` natif pour la raison d'annulation (clé `inventory.session.action.cancel_reason_optional` existe) — rupture UX, non i18n, non stylé, focus non géré.
- `count.page.ts:80` : bouton « Soumettre le comptage » désactivé **seulement si loading** — actif sans aucune modification ; `submitCount()` (158-180) : `if (items.length === 0) return;` (ligne 169) → **clic sans effet, sans message** (P-A1).

---

## 2. Périmètre proposé (code minimal, discipline P-A4)

1. **R-15+R-16** — `stock-location-config.page.ts` :
   - `canArchive()` : ajout `Number(location.childrenCount ?? 0) === 0` (bouton absent si enfants — D1).
   - Clic « Archiver » → `ConfirmModalComponent` (danger, `archive_confirm` existante, message avec label + conséquence) → `archiveLocation()` uniquement sur confirmation.
2. **R-32** — `product-detail.page.ts` : état explicite (S6) si `productId` absent → `app-empty-state` (titre/desc `not_found`) + retour catalogue. `retry()` gardé tel quel.
3. **R-31** — 4 écrans : `toast.success` i18n avant navigation / après mutation (injecter `ToastService` dans `user-detail`).
4. **R-35** — `digital-stamp-config.component.ts` (+ surcharge additive `generateStampHtml(config?)`) :
   - plus aucune persistance à la frappe : `onInput()/onChange()` → aperçu seul (`generateStampHtml(this.config)`).
   - `save()` = seule écriture → `setConfig(this.config)` + toast succès ; bouton `[disabled]="!dirty()"` (dirty = comparaison JSON draft vs baseline).
   - « Réinitialiser » → confirmation danger avant `resetConfig()` + toast.
   - `toggleEnabled()` conserve la persistance immédiate (interrupteur d'activité, effet attendu) — persiste le draft courant.
5. **R-38** — `inventory-session-review.page.ts` : **modale locale** dédiée (champ raison optionnel, i18n existante, Non/Oui) en remplacement du `prompt()` (pas de modification du composant partagé `ConfirmModalComponent` — minimalité). `count.page.ts` : `hasChanges()` computed → bouton `[disabled]="!hasChanges() || store.loading()"` + `return` silencieux remplacé par `toast.info` (`no_changes`).
6. **i18n** — clés ajoutées (fr/en/ar) : succès produit/prix/unités/utilisateur ×3, `products.detail.not_found_*`, `settings.stamp_save_success`, `settings.stamp_reset_confirm_*`, `settings.stamp_dirty_label`, `stock.dashboard.count.no_changes`. Édits **chirurgiques** sur les JSON WT → staging sélectif au commit.

## 3. Hors périmètre (documenté, non traité)
- `window.confirm` d'archivage produit (`product-detail.page.ts:524`) : non listé dans le lot E (déjà une confirmation ; remplacement = cosmétique → G).
- R-13 (unité « metre », wizard) : résiduel du lot D — toujours ouvert, différé (WT `product-create.page.ts:369`).
- Chantier financier R-07/R-08 : exclu par garde-fou contractuel §3.
- Extension de `ConfirmModalComponent` (mode prompt) : écartée (modale locale, minimalité).

## 4. Tests obligatoires (§5 contrat)
- Composants : confirmation archivage (contenu conséquence, confirm→mutation, cancel→rien) ; modale raison annulation (vide→undefined, texte→raison, cancel→rien) ; dirty state stamp (save disabled sans modification, enabled après frappe, save→setConfig+toast) ; reset caution ; toasts succès (3 user + pricing + unit-config + create) ; count (bouton disabled sans diff, clic→info si inerte).
- Routes : product-detail sans id → message explicite (spec existante `product-detail.page.spec.ts` à étendre).
- i18n : clés du lot dans fr/en/ar (script i18n-check).
- Régression : suite front complète + `npm run build` OK ; **backend inchangé**.

## 5. Impacts delta utilisateur (WT non commité)
- `product-create.page.ts` (R-31), `fr/en/ar.json` (clés) — 4 des 16 fichiers WT → **staging sélectif** (précédent : produit command service, lot conditionnement ; i18n L-D `0c1be8f`).

## Verdict requis
GO (ou amendements) sur : périmètre §2, modale raison locale (R-38), dirty/save explicite stamp (R-35), clés i18n. L'implémentation suit l'ordre §2 → tests §4 → RECON post-lot → commit ciblé.

---

## 6. Verdict post-lot (2026-08-11)

**GO reçu** → implémentation complète conformément au périmètre §2.

### Validations
- **Tests front** : `npx ng test` (ChromeHeadless) → **321 SUCCESS** (287 avant lot + **34 nouveaux**).
- **Build** : `npx ng build` → OK (après correction de 2 défauts d'implémentation, cf. §7).
- **i18n** : script i18n-check → 381 clés utilisées / **0 manquante** ; les 14 nouvelles clés vérifiées présentes dans fr/en/ar (conversion JSON). Clé `products.detail.back_to_catalog` déjà existante (3 locales) — aucune création nécessaire.
- **Backend** : **inchangé** (Lot E = frontend uniquement). Delta utilisateur backend (28 M + 11 ??) intact.

### Écarts constatés en implémentation (tous corrigés)
- `product-detail.page.ts` : import + `imports` de `EmptyStateComponent` initialement oubliés (build NG8001/NG8002) — corrigés.
- `stock-location-config.page.ts` : `@if (showArchiveConfirm() && currentLocation() as archiveTarget)` — `as` invalide dans `@if` (NG5002) → `@if (showArchiveConfirm() && currentLocation())` (la variable n'était pas utilisée dans le bloc).
- Specs : `saveUser` exige un draft valide (`validateDraft`) → fixtures remplies ; échec de mutation = feedback **inline** (`error.set`, pas de toast) → test aligné sur le comportement réel ; `submitCount` exige une location (`if (!locationId) return;`) → `selectedLocation` fixée dans le test R-38 ; `ToastService`/`SmpRole` importés avec alias `@core`/chemin relatif corrects.

### Points restants (hors périmètre, documentés)
- `window.confirm` d'archivage produit → Lot G.
- R-13 (unité « metre ») → lot futur (WT `product-create.page.ts`).
- Chantier financier R-07/R-08 → garde-fou contractuel.

### Commit
Commit ciblé Lot E avec **staging sélectif** (hunks WT de `product-create.page.ts` et des 3 JSON exclus), suivant le précédent du lot conditionnement.