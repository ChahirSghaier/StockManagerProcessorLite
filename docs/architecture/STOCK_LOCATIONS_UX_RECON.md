# Stock Locations UX — Hierarchy Alignment (RECON)

Chantier frontend séparé. Page : `/app/stock/locations`.
Statut : **DOCUMENTAIRE — aucun code modifié**. L'implémentation reste fermée tant que
le smoke du Frontend fix n'est pas validé.

## Contexte

Après E5 (hiérarchie canonique `MAGASIN (STORE/ROOT)` ⊃ rayons `DEPARTMENT`, zones
`STORAGE_AREA` ; `DOMICILE (HOME/ROOT)` ; concept `Warehouse` supprimé), la page
`/app/stock/locations` doit représenter ce modèle de façon immédiatement lisible et
rester strictement configurante (aucun changement d'API backend).

## Périmètre analysé (lecture seule)

- `MyStocky/src/app/features/stock/pages/stock-location-config.page.ts` (491 l., standalone, template inline)
- `MyStocky/src/app/features/stock/pages/stock-location-detail.page.ts`
- `MyStocky/src/app/features/stock/pages/organization/organization-tree.page.ts` (consommateur `childKindsFor`)
- `MyStocky/src/app/features/stock/models/location.model.ts` (`LocationTreeNode`, `CreateLocationCommand`, `childKindsFor`)
- `MyStocky/src/app/features/stock/models/stock.model.ts` (`StockLocationSummary`, `locationTypeIcon`, `locationNameKey`)
- `MyStocky/src/app/features/stock/services/location.service.ts`
- `MyStocky/src/app/features/stock/services/stock-query.service.ts` (`locationBase`, endpoints)
- `MyStocky/src/app/features/stock/stores/location.store.ts`
- `MyStocky/src/app/features/stock/utils/location-path.ts`
- `MyStocky/src/app/features/stock/stock.routes.ts`
- Backend référencé (non modifié) : `StockLocationActiveResponse`, `LocationTreeResponse`,
  `LocationHierarchyPolicy.describePolicy()` (ROOT→[STORE]→[DEPARTMENT,STORAGE_AREA] ;
  DEPARTMENT→[DEPARTMENT,STORAGE_AREA] ; STORAGE_AREA→leaf), `StockLocationCreateRequest`
  (format legacy `type/code/warehouseId/parentId` déprécié, inutilisé par ce frontend).
- i18n : `src/assets/i18n/{fr,en,ar}.json`.

## 1. Structure actuelle

`StockLocationConfigPage` : 2 zones — (a) formulaire création/édition (kind-grid
DEPARTMENT/STORAGE_AREA, select parent, read-only infos, activer/désactiver, archiver),
(b) **grille plate** des localisations (`activeLocations`, tri `displayOrder`).
Routes (`stock.routes.ts:9-28`) :

| Route | Guard | Page |
|---|---|---|
| `locations`, `locations/new` | ADMIN | config (create) |
| `locations/:locationCode` | ADMIN/AGENT | detail (`StockLocationDetailPage`) |
| `locations/:locationCode/config` | ADMIN | config (edit) |

Le `StockPage` aiguille : ADMIN → `locations`, sinon → `organization`.

## 2. Modèle DTO reçu du backend

Correspondance **1:1** vérifiée, 16 champs (`StockLocationSummary` ↔
`StockLocationActiveResponse`) ; `LocationTreeNode` ↔ `LocationTreeResponse`.
Identifiant relationnel : **`parentCode`** partout (aucun `parentId` dans la surface
active). Résidus :
- `StockLocationUpdateRequest.code` (frontend-only, jamais envoyé — config page envoie
  label/description/parentCode/displayOrder uniquement) → **G7**.
- `parentId`/`warehouseId` : uniquement dans le DTO backend déprécié (hors portée).

## 3. Construction actuelle de l'arbre

- Arbre pré-nesté reçu de `GET {base}/tree`, stocké tel quel dans `LocationStore.tree`.
- Relations reconstruites **client-side depuis la flat list** quand nécessaire :
  `parentCandidates` (config:277-284, exclusion soi-même + descendants via
  `collectDescendantCodes`), `childLocations` (detail:461-463), breadcrumb
  (`location-path.ts` `resolveLocationPath`/`locationPathLabel`).
- **Aucune vue arborescente** sur `locations` : grille plate → **G2**.

## 4. Règles `childKindsFor(...)`

`location.model.ts:49-59` : lookup `policy.kindRules` par `parentKind`, filtre
`parentTypes`, retourne `childKinds`. `null` si policy non chargée (comportement
défensif : liste complète conservée, le backend reste l'autorité) → **G3**.
Utilisé par `parentCandidatesForKind` (config:291-300) et `organization-tree.page.ts`
(:147 childKindOptions, :184 canAddChild). Reproduit exactement la policy backend.

## 5. `locationBase()` et endpoints

`stock-query.service.ts:30-32` → `/admin|/agent/stock/locations` selon rôle.
Lectures : `tree`, `active`, `default`, `products`, `movements` (admin/agent).
Écritures : **hardcodées `/admin/...`** (create/update/archive) — AGENT ne peut pas écrire.
**G4** : `getPolicy()` passe par `locationBase()` mais `/agent/.../policy` **n'existe pas**
(contrôleur Agent sans route policy) ; neutralisé par `catchError → null` +
route/UI config ADMIN-only. À corriger côté frontend sans toucher l'API.

## 6. Actions disponibles

- Créer (`locationStore.create` → `POST /admin/stock/locations`), kind+parent filtrés par la policy.
- Enregistrer (label/description/parentCode/displayOrder).
- Activer/Désactiver (`toggleActive`), **bloqué sur racines système** (`isSystemLocation` : type STORE/HOME).
- Archiver (guard client : `configured && childrenCount===0 && totalQuantity<=0`, confirm modal, mapping 409).
- Mapping d'erreurs : `duplicate_error`, `no_parent` (regex "/parent/"), 409 → `archive_conflict` (config:322-328, 396-405).
- Après création réussie → navigation **`/organization`** (surprise de parcours → contrat UX §7).

## 7. Incohérences relevées (kind/type/parentCode/affichage)

- **G1 (forte)** : `locationDisplayName`/`typeLabel` priorisent `locationNameKey(type)`
  (clé i18n du type, ex. « Magasin ») sur le **`label` custom** — le nom configuré au
  setup n'apparaît jamais (grille + read-only).
- **G2** : aucune représentation parent→enfant sur `locations` (cible E3/E5 absente).
- **G3** : avec policy en échec, DOMICILE reste proposable comme parent (défensif).
- **G4** : `getPolicy()` URL agent inexistante (flag, sans impact actuel).
- **G5** : **i18n FR déficitaire — 13 clés manquantes** vs EN/AR :
  - `stock.location_config` : 6 (`type_depot_label/desc`, `type_sav_label/desc`, `type_transit_label/desc`) ;
  - `stock.location_detail.conversion_hint` : 1 ;
  - `products.location_config` : 6 (`location_depot`, `desc_depot`, `location_sav`, `desc_sav`, `location_transit`, `desc_transit`) ;
  - `stock.dashboard.session` : **33 clés EN uniquement** (FR/AR absentes) — à trancher.
- **G6 (faible)** : `locationNameKey` gère encore les types legacy `WAREHOUSE`/`SAV`
  (non exposés par l'UI actuelle ; résidu de mapping à nettoyer dans le chantier).
- **G7** : `StockLocationUpdateRequest.code` mort côté frontend.

## 8. Traductions FR/EN/AR

Parité complète sur `stock.organization` (21/21) et `stock.location_names` (8/8).
Déficit : FR (13 clés, cf. G5). EN et AR : 0 manquant (hors `stock.dashboard.session`,
EN-only).

## 9. Tests existants

- `stock-location-config.page.spec.ts` : **20 it** — create mode, hydration (P2-1/P2-3),
  candidats/exclusion (L-C R04), filtrage policy (E4), archive (R15/R16), mapping
  d'erreurs (R21).
- `location.service.spec.ts` : **6 it** — contrat HTTP admin/agent (tree, policy, create,
  update, archive).
- **Non couvert** : rendu visuel hiérarchique (inexistant), priorité label vs key i18n,
  parcours création → affichage.

## 10. Contrat UX minimal (figé — à implémenter après le smoke, zéro API/policy derrière)

1. **Vue arborescente** sur `locations` depuis le `tree` du store (déjà chargé par `GET /tree`) :
   racines `MAGASIN`/`DOMICILE` avec badge Système, enfants indentés (RAYON), sous-enfants
   (zones), tonalités actif/inactif/audit réutilisées, quantités, lien vers `:code`.
2. **Label prioritaire** : `label || key_i18n(type) || code` partout (grille + read-only —
   corrige G1) ; `typeLabel` réservé aux chips.
3. Breadcrumb parent→enfant dans la config page (réutilise `location-path.ts`).
4. Création : parent filtré par la policy (conservé), garde UX explicite sur DOMICILE,
   bouton « + Nouveau » → route `new`.
5. i18n : compléter FR (13 clés) + trancher `stock.dashboard.session`.
6. **Aucune reconstruction client-side de l'arbre** : consommer `GET /tree` tel quel ;
   flat list uniquement pour candidats/actions.
7. Parcours création → **rester sur la vue localisation** (détail ou arbre) au lieu de `/organization`.
8. Nettoyages : `StockLocationUpdateRequest.code` (G7), mapping legacy WAREHOUSE/SAV (G6),
   `getPolicy()` hors `locationBase()` pour AGENT (G4).

## Frontières du chantier

**Dans le périmètre (frontend uniquement)** :
`StockLocationConfigPage`, arbre hiérarchique, labels/chips/breadcrumb, i18n,
consommation frontend de la policy, tests UI, parcours création → détail.

**Hors périmètre (gelés)** :
Backend / E5 (`a6f0052`) 🔒 · S11.4 (`86a74da`) 🔒 · Vente 🔒 · Tampon numérique 🔒 ·
A/B/D/D5 🔒 · `LocationHierarchyPolicy` backend 🔒 · `DefaultLocationResolver` 🔒 ·
Entry/Exit/Transfer/Inventory 🔒.

## Ordre de déroulement

1. Cette RECON déposée (documentaire). ✅
2. Aucune modification de code `stock/locations` avant validation.
3. Terminer le smoke du Frontend fix (parentNode corrigé 2/2, STORE→MAGASIN corrigé —
   parcours navigateur complet non confirmé).
4. 🟢 smoke → `Frontend fix CLOSED 🔒`.
5. Ouvrir l'implémentation `Stock Locations UX` sur cette RECON figée.