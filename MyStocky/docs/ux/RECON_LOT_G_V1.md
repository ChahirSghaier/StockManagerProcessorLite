# RECON — Lot G (P3 / Polish) — post-implémentation

Date : 2026-08-12 — Branche : release/1.0-rc2 — Base : 867d98d (Lot F)
Périmètre : contrat UX_UI_CONTRACT_V1.1.md, lot G = constats R-37, R-39→R-47, R-51→R-53.

## Méthode

1. RECON pré-lot (2 agents explore + vérifications manuelles) sur les 13 constats du lot G.
2. GO utilisateur sur le périmètre (18 nouvelles clés i18n + 3 modifs + 1 renommage, ×3 locales).
3. Implémentation (22 fichiers touchés, 1 composant supprimé).
4. Tests : specs ciblés puis suite complète **351 SUCCESS** (334 avant lot, +17 nouveaux).
5. Build production OK (88.9 s), aucun warning AOT.
6. i18n : 31 clés Lot G vérifiées présentes ×3 locales (0 manquante).
7. Staging sélectif : JSON via rejeu des transformations sur blobs HEAD + `update-index --cacheinfo` avec assertion `staged == expected` ; setup-wizard entier (100 % Lot G).

## Constats — statut

| R | Fichiers | Statut |
|---|----------|--------|
| R-37 | inventory-count-input (+spec), inventory-line-table (+nouveau spec), inventory-session-count | ✅ `#inputEl` + `focus()`, `autofocus` retiré ; `@ViewChildren` + `handleEnter` (focus ligne suivante) ; binding `(onEnter)` page et `onNextLine()` supprimés. Tests : focus réel, Enter→counted+enter, pas de focus au-delà de la dernière ligne. |
| R-39 | entry/exit (+specs), receiving-detail, session-count/review/detail | ✅ `confirm_sentence`/`confirmSummary` paramétrés ({qty,location,before,after}, fallback `selected_location`) ; `Date:` → clé date ; `'RCV'` → `receive_btn` ; `'Receipt failed'` → `receipt_failed` ; `'Session ID missing'` → `missing_session` ×3. |
| R-40 | ar/en/fr.json | ✅ `sku_label`/`name_label`/`category_label` sans ` * ` (badge `[required]` fait foi). |
| R-41 | login.page.ts | ✅ `[disabled]="loading()"` seul — les messages `username_required`/`password_required` restent atteignables. |
| R-42 | setup-wizard.page.ts | ✅ `<form (ngSubmit)="onFormSubmit()">`, 3 boutons `type="submit"` sans `(click)` (aucun double déclenchement), `backendOffline` + message, fallbacks `error.default_title` ×3. |
| R-43 | product-create.page.ts | ⚠️ code OK (`[max]="100"`, `tauxTva: 0` si TVA désactivée) — **commit différé** : fichier WT entrelacé avec le chantier utilisateur. Testé (spec Lot G, 2 tests tauxTva). |
| R-44 | product-create.page.ts | ⚠️ `marginNA()` + `products.create.margin_na` (fini le 100 % trompeur) — commit différé (voir R-43). Testé. |
| R-45 | product-location-config.component.ts | ✅ suppression totale (composant orphelin — aucune référence hors lui-même). |
| R-46 | product-create.page.ts | ⚠️ hint `sku_autogen_hint` + `skuManuallyEdited` (logique déjà en place : d.identity.sku/skuError reset) ; `field === 'sku'` → skuError — commit différé (voir R-43). Testé. |
| R-47 | smp-password-field, setup-wizard, user-detail | ✅ `TranslateService` injecté (strengthLabel → `setup_wizard.password_{strong,medium,weak}` + aria show/hide i18n), `'Admin'` → `users.management.role_admin` (clé existante). |
| R-51 | organization-tree, product-pricing, product-categories | ✅ `ancestorsExpanded` retiré de `flattenTree` ; CSS morts `.pricing-guide` et `.categories-pager span` supprimés ; `preferredLocationCode()` retiré (entry/exit) — transfer : ⚠️ commit différé (fichier 100 % chantier utilisateur, notre suppression entrelacée). |
| R-52 | license-activation (+spec) | ✅ pattern `^SMPL\.v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$` aligné backend (SMPL.v1, 4 parties, base64url) + message `license.activation.error_format` ; **setTimeout auto-redirect supprimé** (l'état ACTIVE_LIFETIME a déjà le bouton `goToDashboard`, clé `license.activation.go_to_dashboard` existante). Tests : rejets (<4 parties, >4 parties, mauvais préfixe) + acceptation 4 parties + non-navigation auto (fakeAsync tick 2100). |
| R-53 | scanner-settings, printer-settings | ✅ `settings.scanner_ok` (clé trompeuse « Scanner prêt » sur sauvegarde) → `settings.scanner_saved` ; `'…'` → `settings.printer_testing`. |

## i18n — bilan

- 19 ajouts ×3 locales (dont `scanner_saved` qui remplace `scanner_ok`), 3 libellés réécrits, `settings.scanner_ok` supprimé.
- Les clés `setup_wizard.password_too_short` et `users.management.role_admin` existaient déjà (non injectées).
- Assertion post-staging : contenu index == HEAD + transformations (aucun hunk utilisateur dans le staged).

## Fichiers commités (Lot G)

22 fichiers + 1 suppression + 3 JSON (staged sélectif) + RECON.
**Non commités (blocage chantier utilisateur, précédent lots E/F)** : `product-create.page.ts`, `transfer.page.ts` — nos changements R-43/44/46/51 y sont en WT. Les specs les couvrent déjà (nouveaux tests Lot G).

## Vérifications terminales

- `ng test` suite complète : **351 SUCCESS, 0 échec** (17 nouveaux tests : entry/exit corrigés + count-input ×2, line-table ×4, license ×2(format)+1(non-nav), product-create ×6).
- `ng build --configuration production` : OK.
- i18n-check ciblé Lot G (31 clés ×3 locales) : OK.
- Aucune référence restante : `Session ID missing`, `Receipt failed`, hard-coded `'…'`, `scanner_ok`, `preferredLocationCode`, `additionalUnits`, `ancestorsExpanded`, `product-location-config`.