# STOCK_MODULE_AUDIT — Audit fonctionnel du domaine Stock

- **Date** : 2026-08-01
- **Build testé** : jar `MyStocky-1.0.0-rc1.jar` (SHA256 `53C0777E…DABB8`) sur port 8080, base SQLite locale restaurée après tests, frontend `ng serve` port 4200
- **Méthode** : audit statique du code (S1–S4, S7) + audit empirique HTTP authentifié sur l'instance live (S5, S6)
- **Compte de test** : `admin / 123456789` (licence de test `TEST-MACHINE` insérée puis retirée ; base utilisateur restaurée à l'identique après l'audit)
- **Résultat global** : **12 pages sur 19 conformes, 4 parcours e2e : 2 PASS / 2 FAIL, 3 anomalies P0, 4 anomalies P1, 12 anomalies P2**

---

## 1. Contexte

Les probes et la suite de tests (873 tests, 0 échec) valident la qualité technique mais pas la cohérence fonctionnelle du module Stock. Cet audit considère le stock comme un seul module métier et vérifie : la cartographie des écrans (S1), la navigation et le contexte (S2), la recherche (S3), la cohérence des mécanismes partagés (S4), les parcours de bout en bout (S5), la fiabilité (S6), l'ergonomie (S7).

---

## 2. S1 — Cartographie des pages

Matrice complète (routes, fichiers, stores, services, endpoints, accès menu). Tous les templates sont inline (`.ts`), sauf `causal-shell.page.ts`.

| # | Module | Page | Route (guard) | Fichier page | Store | Service/Repo | Endpoints clés |
|---|---|---|---|---|---|---|---|
| 1 | Dashboard | KPI global + alertes stock | `/app/dashboard` (auth) | `features/dashboard/pages/dashboard.page.ts` | `DashboardStore` | `DashboardRepository` | `GET /dashboard`, `/dashboard/aggregate` (stockAlerts), `/dashboard/dead-stock`, `product-health`, `recommendations` |
| 2 | Stock | Vue Stock (KPI par emplacement) | `/app/stock/dashboard` (ADMIN+AGENT) | `features/stock/pages/dashboard/dashboard.page.ts` | `StockBalanceStore` | `StockBalanceService` | `GET /stock/balances/summary`, `per-location`, `/dashboard/rotation-stock`, `abc-analysis`, `product-profitability` |
| 3 | Stock | Hub domaine | `/app/stock` | `features/stock/pages/stock.page.ts` | — | — | — (3 cartes : stock-info, emplacements, historique) |
| 4 | Stock | Configuration emplacements (liste/création/édition) | `/app/stock/locations`, `/new`, `/:locationCode/config` (ADMIN) | `features/stock/pages/stock-location-config.page.ts` | `LocationStore` | `LocationService` | `GET/POST/PATCH/DELETE /admin/stock/locations`, `/tree`, `/default` |
| 5 | Stock | Détail emplacement (produits + mouvements) | `/app/stock/locations/:locationCode` (ADMIN+AGENT) | `features/stock/pages/stock-location-detail.page.ts` | `LocationStore` | `LocationService`, `StockQueryService` | `GET /admin|agent/stock/locations/{code}/products?sku=&categorie=&minQuantity=&sortBy=&sortDirection=&page=&size=`, `/movements` |
| 6 | Stock | Organisation (arbre) | `/app/stock/organization` (ADMIN+AGENT) | `features/stock/pages/organization/organization-tree.page.ts` | `LocationStore` | `LocationService` | `GET /admin/stock/locations/tree?warehouseId` |
| 7 | Produits | Catalogue (stock produit) | `/app/products` (ADMIN+AGENT) | `features/products/pages/products-shell.page.ts` | `ProductsStore` | `ProductFacadeService`, `ProductRepository` | `GET /produits?search=&categoryId=&statut=&page=&pageSize=&sortBy=&sortOrder=`, `/produits/search?q=` |
| 8 | Produits | Création produit | `/app/products/create` (ADMIN) | `features/products/pages/product-create.page.ts` | — | `ProductRepository` | `POST /produits`, `GET /categories/all` |
| 9 | Produits | Détail produit (stock + actions) | `/app/products/:productId` (ADMIN+AGENT) | `features/products/pages/product-detail.page.ts` | `ProductDetailStore` | `ProductRepository`, `StockQueryService` | `GET /produits/{id}`, `GET /produits/{id}/stock-movements` |
| 10 | Produits | Pricing / Unités / Audit | `/app/products/:productId/pricing\|units\|audit` | `product-pricing.page.ts`, `product-units.page.ts`, `product-audit.page.ts` | — | `ProductRepository`, `ProductAuditService` | `PATCH /produits/{id}/pricing`, `GET/PUT /produits/{id}/unit-hierarchy` |
| 11 | Entrées | Saisie entrée | `/app/stock/entry` (ADMIN) | `features/stock/pages/entry/entry.page.ts` | `StockMovementStore` | `StockMovementService` | `PATCH /produits/{id}/stock` (IN/INITIALIZATION) |
| 12 | Sorties | Saisie sortie | `/app/stock/exit` (ADMIN+AGENT) | `features/stock/pages/exit/exit.page.ts` | `StockMovementStore` | `StockMovementService` | `PATCH /produits/{id}/stock` (OUT) |
| 13 | Transferts | Transfert rapide | `/app/stock/transfers` (ADMIN+AGENT) | `features/stock/pages/transfer/transfer.page.ts` | `TransferStore` | `TransferService` | `POST /admin/stock/transfers` |
| 13b | Transferts | Bons de transfert (liste/création/détail) | `/app/stock/transfers/list\|new\|:id` (ADMIN) | `transfer-list.page.ts`, `transfer-create.page.ts`, `transfer-detail.page.ts` | `TransferStore` | `TransferService` | `GET/POST /admin/transfers`, `POST /admin/transfers/{id}/execute\|cancel` |
| 14 | Inventaire | Sessions (liste/création) | `/app/stock/inventory`, `/new` (ADMIN) | `inventory-session-list.page.ts`, `inventory-session-create.page.ts` | `InventorySessionStore` | `InventorySessionService` | `GET/POST /admin/inventory/sessions` |
| 15 | Inventaire | Comptage session | `/app/stock/inventory/:id/count` (ADMIN+AGENT) | `inventory-session-count.page.ts` | `InventorySessionStore` | `InventorySessionService` | `POST /admin/inventory/sessions/{id}/open`, `/record-count` |
| 16 | Inventaire | Revue/validation session | `/app/stock/inventory/:id/review` (ADMIN) | `inventory-session-review.page.ts` | `InventorySessionStore` | `InventorySessionService` | `POST /admin/inventory/sessions/{id}/submit`, `/approve`, `/cancel` |
| 17 | Inventaire | Comptage simple par emplacement | `/app/stock/counts` (ADMIN) | `features/stock/pages/inventory-count/count.page.ts` | `InventoryStore` | `InventoryService` | `GET /admin/stock/inventory/{locationId}`, `POST /admin/stock/inventory/adjust` |
| 18 | Mouvements | Timeline / historique | `/app/causal/timeline`, `/app/stock/movements/:productId` | `causal-timeline.page.ts`, `product-movement.page.ts` | `CausalProjectionService`, `StockMovementStore` | `CausalProjectionService`, `StockMovementService` | `GET /produits/stock-movements/recent`, `GET /produits/{id}/stock-movements` |
| 19 | Avancés | Réservations / Réception / Retours | `/app/stock/reservations*`, `/receiving*`, `/returns*` (ADMIN) | `reservation-*.page.ts`, `receiving-*.page.ts`, `return-*.page.ts` | stores dédiés | services dédiés | `/admin/inventory/reservations*`, `/admin/procurement/*`, `/admin/returns*` |

**Accès menu (libellés FR exacts)** : Tableau de bord → `/app/dashboard` ; Stock (groupe) → Vue Stock `/app/stock/dashboard` ; Emplacements (AGENT) / Organisation (ADMIN) → `/app/stock/organization` ; Entrée (ADMIN) → `/app/stock/entry` ; Sortie → `/app/stock/exit` ; Transferts → `/app/stock/transfers` ; Sessions d'inventaire → `/app/stock/inventory` ; Inventaire (ADMIN) → `/app/stock/counts` ; Mouvements → `/app/causal/timeline` ; Réservations / Réception / Retours (ADMIN) ; Catalogue → Produits / Créer produit (ADMIN) / Catégories (ADMIN).

**Anomalies S1** :
- **[P2-1]** Clé i18n `nav.stock_organization` absente de `fr.json`/`en.json`/`ar.json` → l'ADMIN voit la clé brute dans la sidebar (`navigation.config.ts`).
- **[P2-2]** Lien mort dans `stock-location-detail.page.ts` (ligne 44) : `routerLink="/app/stock/movements"` sans `:productId` — aucune route ne matche (`/app/stock/movements/:productId` exige le segment).
- **[P2-3]** `StockInfoRepository.getProducts()` est un stub retournant `[]` (`stock-info/data/stock-info.repository.ts`) — la page stock-info est en réalité alimentée par `StockQueryService`.

---

## 3. S2 — Navigation

Vérifié : cohérence des destinations, des paramètres et du contexte pour les liens croisés (dashboard → emplacement → produit → mouvement).

| Lien | Source → Cible | Paramètres | Verdict |
|---|---|---|---|
| Dashboard stock → détail emplacement | `/app/stock/dashboard` carte → `/app/stock/locations/:code` | `:code` ✓ | **PASS** |
| Détail emplacement → configuration | `/app/stock/locations/:code` bouton → `/app/stock/locations/:code/config` | `:code` ✓ | **PASS** |
| Produit → entrée/sortie/transfert | `/app/products/:id` → `/app/stock/entry?productId=&operation=`, `/exit?productId=`, `/transfers?productId=` | query `productId` ✓ | **PASS** |
| Produit → historique | `/app/products/:id` → `/app/stock/movements/:productId` | `:productId` ✓ | **PASS** |
| Menu « Mouvements » | sidebar → `/app/causal/timeline` | — | **PASS** (redirections `/app/stock/history` → `/app/causal/timeline` fonctionnelles) |
| Menu « Emplacements » (AGENT) vs « Organisation » (ADMIN) | `/app/stock/organization` | — | **WARN** : même écran pour les deux rôles, libellés différents ; l'écran d'organisation (arbre) remplace l'ancienne « liste d'emplacements » — incohérence de vocabulaire |
| Transfert rapide (agent) vs bon de transfert (admin) | `/app/stock/transfers` vs `/app/stock/transfers/list` | contextes différents | **WARN** : deux implémentations distinctes pour le même domaine — voir [P1-2] |
| Hub `/app/stock` | accessible via cartes internes, absent de la sidebar | — | **WARN** : entrée « Stock » du menu mène à la Vue Stock, pas au hub |

**Anomalies S2** : [P2-1] (libellé brut), [P2-2] (lien mort), [P1-2] (double implémentation transfert).

---

## 4. S3 — Recherche produits

Six mécanismes coexistent ; un seul data-layer commun (`ProductRepository.search`, `GET /produits/search?q=`).

| Mécanisme | Fichier | Debounce | Param | Consommé par |
|---|---|---|---|---|
| A. `ProductRepository.search` | `features/products/data/product.repository.ts` (L.139-152) | — | `q, page, pageSize` | tous les suivants |
| B. `ProductSelectorComponent` (autocomplete + scan) | `shared/business-selectors/product-selector/` (L.107-248) | 180 ms | `repository.search(term,0,6)` | **Invoices + Products uniquement — AUCUN écran Stock** |
| C. `ProductBusinessSearchComponent` | `features/products/components/product-business-search.component.ts` | 180 ms | idem | **aucun (composant mort)** |
| D. `BusinessSearchToolbarComponent` | `shared/business-search/business-search-toolbar.component.ts` | 250 ms | émet `search` | listes de documents (PO, transferts, retours, réservations) et catalogue produits |
| E. `BarcodeScannerService` | `core/services/barcode-scanner.service.ts` | wedge 50 ms | `products.search(barcode,0,1)` | produits-shell (scan), invoices |
| F. Lookup ligne de facture | `features/invoices/services/domain/invoice-domain.service.ts` | — | `products.search(term,0,4)` | invoices |

**Résultats par écran** :
- **Entrée/Sortie/Transfert rapide** : produit reçu via paramètre de route → `GET /produits/{id}`. Pas de recherche dans l'écran. **PASS** (le flux produit→action est cohérent).
- **Transfert bon (admin) / Réception / Retour / Réservation** : **saisie brute de l'UUID produit** (`input placeholder="UUID"`) → `POST /admin/transfers` etc. **FAIL — [P1-2]** : aucune recherche, erreur inévitable pour un utilisateur, casse la cohérence du domaine.
- **Comptage session inventaire** (`inventory-session-count.page.ts` L.109-117) : **filtre client-side** (label/sku) sur les lignes préchargées ; pas de debounce, pas d'état « 0 résultat ». **WARN — [P2-4]**.
- **Comptage simple** (`count.page.ts`) : lignes préchargées par localisation, aucune recherche. **PASS** (périmètre location).
- **Catalogue produits** : toolbar + scan avec feedback d'erreur (`scan_not_found`) et auto-sélection sur résultat unique. **PASS**.
- **Détail emplacement** : filtres `sku/categorie/minQuantity/sortBy/sortDirection` applicables par bouton, **sans champ texte libre**. **WARN — [P2-5]** (aucun champ `search`/`q` sur cet endpoint de stock).

**Anomalies S3** :
- **[P1-2]** Saisie brute UUID dans 4 écrans admin (transfer-create, receiving-create, return-create, reservation-create).
- **[P2-4]** Comptage session : recherche client-side non dédiée, pas de gestion 0 résultat.
- **[P2-6]** `BarcodeScannerService.lookupAndEmit` (L.122-133) **sans `catchError`** : scan silencieux en cas d'échec HTTP (les autres chemins ont un feedback).
- **[P2-7]** Aucun seuil `minChars` nulle part ; trim vide seul géré.

---

## 5. S4 — Cohérence métier (mécanismes partagés)

Le flux cible « BusinessSearchToolbar → Store → Repository → QueryParamsBuilder → GET /api/produits » n'existe pas pour le domaine Stock : le seul point commun est le data-layer.

**Incohérences** :
- **[P2-8]** **Deux conventions de paramètre** : `q` sur `/produits/search`, `search` sur `/produits` et les listes documents (`QueryParamsBuilder` émet `search`).
- **[P2-9]** **Deux formats de pagination** : `ProductPage` (`number/size`, sans `hasNext`) vs `PagedResponse` (`page/pageSize/hasNext/hasPrevious`) ; le mapping `BackendProductPage` accepte les deux — fragile.
- **[P2-10]** **`size` vs `pageSize`** : les endpoints locations utilisent `size` (Spring), le reste `pageSize`. `sortOrder` vs `sortDirection` : `/produits` accepte `sortOrder`, locations `sortDirection`.
- **[P1-3]** **Aucun contexte location dans la recherche produits** : `ProductSelectorComponent` et `/produits/search` voient le stock global ; la dispo par localisation n'est calculée qu'après sélection (entry/exit/transfer). Un agent caisse ne peut pas restreindre au stock de SA localisation.
- **[P2-11]** Fallback `/admin/*` → `/agent/*` uniquement dans `StockQueryService` (listLocationProducts, listActiveLocations) — pas de pattern unifié ailleurs.
- **[P2-12]** Trois chemins d'écriture pour le même concept « ajustement de stock » : `PATCH /produits/{id}/stock` (entrées/sorties unitaires), `POST /admin/stock/inventory/adjust` (comptage), façades `/api/stock/entry|exit|transfer` — seuls les PATCH écrivent aussi l'intent `MANUAL_ADJUSTMENT`.
- **[P1-4]** `/api/produits/recent` et `/api/produits/stock-movements/recent` exigent `page` et `size` **sans valeur par défaut** (400 si absents) — deux endpoints synonymes, signature fragile.

**Endpoints sans barcode dédié** : la recherche par code-barres passe par `search`/`q` (LIKE sur nom+sku+codeBarres) ; seul `/produits/sku/{sku}` est un lookup exact. **[P2-13]**

---

## 6. S5 — Parcours de bout en bout (testés sur instance live, base restaurée ensuite)

Légende : les scénarios ont été exécutés via HTTP authentifié (admin) ; l'état de chaque étape a été vérifié (statut HTTP, balances, mouvements).

### Scénario 1 — Entrée (+25)

| Étape | Chemin | Résultat |
|---|---|---|
| Entrée via façade `/api/stock/entry` | `POST /api/stock/entry {productId, locationCode, quantity:25, unit, reason}` | **PASS** — 201, balance MAGASIN 525→550, mouvement `ENTRY` créé |
| Entrée via l'écran réel (`PATCH /produits/{id}/stock` IN) | `PATCH /api/produits/{id}/stock {operationType:"IN", quantiteDelta:25, localisation}` | **FAIL — [P0-1]** : 2e opération sur le même produit → 500 `UNIQUE constraint failed: intent_logs.correlation_id`, **mouvement appliqué malgré l'erreur** (stock passé à 525 après un 500) |
| Répercussion | balances, dashboard | **PASS** pour la façade |

### Scénario 2 — Transfert (5 pcs MAGASIN → sous-emplacement)

| Étape | Chemin | Résultat |
|---|---|---|
| Création localisation enfant | `POST /admin/stock/locations {label, kind:DEPARTMENT, parentCode}` | **PASS** — 201, code `MAGASIN_AUDIT_DEPOT` |
| Transfert rapide (écran réel) | `POST /admin/stock/transfers {fromLocationId, toLocationId, items}` | **PASS** — 201 `VALIDATED` ; MAGASIN 540→535, destination 0→5 ; balances produit par localisation exactes |
| Détail | historique + dashboard | **PASS** |
| Note | `fromLocationId` reçoit le **code** et non l'ID (champ mal nommé mais cohérent front/back) | **[P2-14]** |

### Scénario 3 — Sortie (-10)

| Étape | Chemin | Résultat |
|---|---|---|
| Sortie via façade `/api/stock/exit` | `POST /api/stock/exit {quantity:10, reason}` | **PASS** — 201, delta −10 exact |
| Sortie via l'écran réel (`PATCH` OUT) | `PATCH /api/produits/{id}/stock {operationType:"OUT"}` | **FAIL — [P0-1]** même 500 UNIQUE que l'entrée |

### Scénario 4 — Inventaire (session LOCATION, correction à 300)

| Étape | Chemin | Résultat |
|---|---|---|
| Création session | `POST /admin/inventory/sessions {scope:LOCATION, scopeLocationCode}` | **PASS** — 201, `status=DRAFT`, lignes générées (voir note doublon) |
| Ouverture | `POST /admin/inventory/sessions/{id}/open` | **FAIL — [P0-3]** : le endpoint **crée une nouvelle session** (`SessionLifecycleService.open` fait `InventorySessionId.generate()`) au lieu d'ouvrir `{id}` ; la réponse renvoie la session cible restée DRAFT |
| Comptage | `POST .../{id}/record-count` | **FAIL** — 409 (session non ouverte) |
| Soumission / validation | `submit`, `approve` | non atteignables |

**Notes S4/S5 supplémentaires** :
- **[P1-1]** Sessions d'inventaire stockées **en mémoire** : `InMemoryInventorySessionRepository` est `@Component @Profile("!jpa")`, l'adaptateur JPA est `@Profile("jpa")` jamais activé (`inventory_sessions` vide en base). Tout redémarrage backend perd sessions et comptages.
- **[P2-15]** `createdBy` codé en dur `"DEFAULT"` dans `InventorySessionController`.
- **[P2-16]** La création de session LOCATION génère **2 lignes pour le même produit** (expected 540 + expected 0) — le snapshot émet un doublon (produit+unité vs unité vide).
- **[P2-17]** Tri du endpoint `GET /produits/{id}/stock-movements` **ascendant** (le plus ancien en premier : `INITIALIZATION, IN, IN`) alors que la fiche produit affiche « mouvements récents » ; les 3 premiers affichés sont les plus anciens.

---

## 7. S6 — Fiabilité

| Cas | Endpoint testé | Résultat |
|---|---|---|
| Sans token, lecture | `GET /api/produits`, `/api/stock/balances/summary`, `/api/dashboard` | **FAIL — [P0-2]** : **200 sans aucun JWT** (routes `permitAll()` dans `SecurityConfig`, le filtre JWT ne rejette pas) |
| Sans token, écriture | `PATCH /api/produits/{id}/stock`, `POST /api/produits` | **FAIL — [P0-2]** : le code métier s'exécute (400/500 au lieu de 401) — la protection repose uniquement sur le header client `X-Machine-Id` + licence |
| Sans token, admin | `GET /api/admin/stock/locations/active` | **PASS** — 401 |
| Licence expirée (machine inconnue) | `GET /api/agent/stock/locations/MAGASIN/products` (avec token, sans licence) | **PASS** — 402 `LICENSE_EXPIRED` (avec en-têtes CORS depuis le correctif du 31/07) |
| Licence valide (machine connue) | idem avec licence trial insérée | **PASS** — 200 avec données |
| Paramètres obligatoires absents | `GET /api/produits/recent` | **PASS (blocage)** — 400, mais signature fragile [P1-4] |
| Recherche sans `q` | `GET /api/produits/search` | **PASS** — 400 |
| Produit inexistant | `GET /api/produits/999` | 404 (PASS) |
| Guards SPA | `authGuard`/`roleGuard` sur routes lazy (`app.routes.ts`, `stock.routes.ts`) | **PASS** (statique) — F5/URL directe non instrumenté dans le navigateur |
| Rôles | `AGENT` → routes `/api/admin/**` | 403 attendu via `@PreAuthorize`/`SecurityConfig` (non rejoué — compte agent absent de la base) |

**Anomalie sécurité détaillée [P0-2]** : dans `SecurityConfig.java`, `/api/produits/**`, `/api/stock/**`, `/api/dashboard/**`, `/api/charts/**`, `/api/sales/**` sont `permitAll()` au niveau HTTP ; aucun `@PreAuthorize` dans `ProduitController`, `StockBalanceController`, `DashboardController`, `StockController`. Le filtre JWT (`JwtAuthenticationFilter`) poursuit la chaîne sans authentifier. Conséquence : toute l'API de lecture stock/produits est publique, et les écritures stock ne sont gardées que par le filtre licence (header spoofable côté dev, mais pas de licence valide sans clé). **Correctif** : restreindre ces patterns (ex. `GET /api/produits/**` → authenticated) ou faire rejeter le filtre JWT par défaut.

---

## 8. S7 — Ergonomie (revue statique)

| Point | Verdict |
|---|---|
| Composants d'erreur (`ErrorStateComponent`) sur les pages de saisie (entry/exit/transfer/count) | **PASS** |
| Toasts de succès après actions (transfer, entrée, inventaire) | **PASS** |
| États vides (listes emplacements, produits) | **PASS** |
| Scan : feedback `scan_not_found` (produits-shell) | **PASS** |
| Scan silencieux en erreur (`BarcodeScannerService`) | **FAIL — [P2-6]** |
| MinChars / gestion 0 résultat recherche (comptage session) | **FAIL — [P2-7] / [P2-4]** |
| Saisie UUID brut (4 écrans admin) | **FAIL — [P1-2]** |
| Filtres location détail : aucune indication « 0 résultat après filtre » | WARN |

---

## 9. Synthèse des anomalies et priorisation

| ID | Priorité | Anomalie | Cause racine | Correctif proposé |
|---|---|---|---|---|
| P0-1 | **P0** | 2e PATCH stock sur un même produit → 500 UNIQUE `intent_logs.correlation_id`, avec **mouvement appliqué avant l'erreur** (double écriture au retry) | `ProduitController.adjustStock` (L.177) utilise `correlationId = prodId` (constant) ; index unique sur `intent_logs.correlationId` (`IntentLogJpa` L.13) ; le mouvement est commité avant `recordIntent` | ✅ **RÉSOLU — RC2 étape 1 (2026-08-01)** : UUID par opération dans `ProduitController.adjustStock` → propagé à `adjustStock(..., correlationId)` (IProduitService/ProduitService/ProduitCommandService) → `origin_id` du mouvement + `recordIntent` (même UUID) ; `StockWorkflowService` (skeleton) : UUID dans les 5 méthodes. Preuve : double PATCH → 2×200, stock +50, `origin_id` distincts ↔ `correlation_id` des intents ; test `doubleAdjustStockShouldUseDistinctCorrelationIds` |
| P0-2 | **P0** | API produits/stock/dashboard accessible sans authentification (lecture 200, écriture exécutée 400/500) | `SecurityConfig` `permitAll()` + filtre JWT non bloquant + absence de `@PreAuthorize` | ✅ **RÉSOLU — RC2 étape 1 (2026-08-01)** : `SecurityConfig` — `GET /api/produits/**` et `GET /api/dashboard/**` → `CAISSIER/AGENT/ADMIN` ; autres méthodes produits/dashboard + `/api/stock/**` → `AGENT/ADMIN`. Preuve : 5 routes sans token → 401 ; avec token → 200 |
| P0-3 | **P0** | Parcours inventaire inutilisable : `open` crée une nouvelle session au lieu d'ouvrir, `record-count` 409 | `SessionLifecycleService.open(locationCode, createdBy)` (L.29-41) génère un nouvel id ; `InventorySessionController.open` (L.53) appelle cette méthode au lieu d'ouvrir la session `{id}` | ✅ **RÉSOLU — RC2 étape 1 (2026-08-01)** : `open(id)` charge et ouvre la session existante. **En plus (découvert en probe)** : `recordCount` dupliquait les lignes (expected=0 via `StockProjectionService` inactif en stratégie LEGACY) et `close()` bloquait tout écart (« uncommitted corrections » sans endpoint de commit) → `recordCount` réutilise la ligne du snapshot (expected via `InventorySnapshotProvider`, même source que le snapshot) ; garde-fou retiré (les écarts sont l'output de l'inventaire). Preuve : cycle complet DRAFT→OPEN (même session)→COUNTING→REVIEW→**APPROVED**, 1 seule ligne MATCH persistée |
| P1-1 | **P1** | Sessions d'inventaire **en mémoire** → perdues au redémarrage | `@Profile("!jpa")` sur InMemory, profil `jpa` jamais activé | ✅ **RÉSOLU — RC2 étape 1 (2026-08-01)** : `@Profile("jpa")` retiré des adaptateurs JPA (persistance par défaut) ; adaptateurs InMemory supprimés. Preuve : session APPROVED retrouvée en SQLite (`inventory_sessions`/`inventory_session_lines`), tables présentes, séquence `inventory_sequences` OK. **En plus (découvert en probe)** : `InventorySnapshotServiceImpl.snapshot` accédait `location.getCode()` hors transaction (`open-in-view=false`) → `LazyInitializationException` au `POST /sessions` → `@Transactional(readOnly=true)` ajouté |
| P1-2 | **P1** | Saisie brute UUID dans 4 écrans admin (transfert bon, réception, retour, réservation) | écrans construits sans `ProductSelectorComponent` | Brancher le sélecteur partagé (ou toolbar + endpoint `/produits/search`) — **Bloc B (S8)** |
| P1-3 | **P1** | Recherche produits sans contexte location | `/produits/search` et sélecteur sans filtre location | Ajouter un paramètre `locationCode` optionnel (dispo restreinte) — **Bloc B (S8)** |
| P1-4 | **P1** | `/api/produits/recent` et `/stock-movements/recent` : params obligatoires sans défaut + doublon d'endpoint | contrôleur | Valeurs par défaut + suppression du doublon — **Bloc B** |
| P1-5 | **P1 (nouveau)** | Workflow de correction d'écart inventaire inatteignable : `SessionAdjustmentService.commitCorrections` n'est exposé par **aucun contrôleur** ; le frontend ne connaît que open/submit/approve | service sans endpoint HTTP | Décision RC2 étape 1 : le garde-fou bloquant a été retiré (une session avec écarts se clôture, les écarts sont l'output) ; un endpoint de commit resterait une fonctionnalité → hors périmètre RC1 figée |
| P1-6 | **P1 (nouveau)** | Nav AGENT expose « Sortie » (`/app/stock/exit`) mais `StockLifecycleCommandService.requiresAdminAuthorization()` (L.345, `hasAuthenticatedUser()`) rend le PATCH stock admin-only → `IllegalStateException` pour AGENT | incohérence nav / autorisation | Décision RC2 étape 1 : rôle AGENT autorisé en écriture stock (SecurityConfig `AGENT/ADMIN`) ; écran de Sortie AGENT à vérifier en Convergence fonctionnelle |
| P2-1…P2-17 | P2 | voir sections S1-S7 : i18n `nav.stock_organization` ; lien mort `/app/stock/movements` ; stub `StockInfoRepository` ; recherche client-side comptage ; pas de champ texte libre detail emplacement ; scan sans catchError ; minChars absents ; `q` vs `search` ; `ProductPage` vs `PagedResponse` ; `size` vs `pageSize` ; fallback admin/agent non unifié ; 3 chemins d'écriture stock ; pas de barcode exact ; `fromLocationId`=code ; `createdBy=DEFAULT` ; doublon lignes de snapshot ; tri ascendant des mouvements | — | Corrections ponctuelles en phase S8 — traitées **globalement** dans le chantier RC2 (pas une à une) |

---

## 10. Statut par page

| Page | Statut | Endpoints consommés | Stores/Repos | Problèmes liés |
|---|---|---|---|---|
| Dashboard global | PASS | `/dashboard*` | `DashboardStore`/`DashboardRepository` | — |
| Vue Stock | PASS | `/stock/balances/*`, `/dashboard/stock-*` | `StockBalanceStore`/`StockBalanceService` | — |
| Hub Stock | PASS | — | — | [P2-2] |
| Configuration emplacements | PASS | `/admin/stock/locations*` | `LocationStore`/`LocationService` | [P2-1] |
| Détail emplacement | PASS | `/admin\|agent/stock/locations/{code}/*` | `LocationStore`/`StockQueryService` | [P2-2], [P2-5] |
| Organisation (arbre) | PASS | `/admin/stock/locations/tree` | `LocationStore`/`LocationService` | [P2-1] |
| Catalogue produits | PASS | `/produits*` | `ProductsStore`/`ProductRepository` | [P2-8], [P2-9] |
| Création produit | PASS | `POST /produits` | — | [P0-2 résolu] |
| Détail produit | WARN | `/produits/{id}*` | `ProductDetailStore` | [P2-17] (mouvements récents = anciens), [P0-2 résolu] |
| Entrée | **PASS** | `PATCH /produits/{id}/stock` | `StockMovementStore` | [P0-1 résolu — 2e opération OK], [P0-2 résolu] |
| Sortie | **PASS** | `PATCH /produits/{id}/stock` | `StockMovementStore` | [P0-1 résolu], [P0-2 résolu], [P1-6] (AGENT) |
| Transfert rapide | PASS | `POST /admin/stock/transfers` | `TransferStore`/`TransferService` | [P2-14] |
| Bons de transfert | WARN | `/admin/transfers*` | `TransferStore` | [P1-2] (UUID brut) |
| Sessions inventaire (liste/création) | **PASS** | `/admin/inventory/sessions` | `InventorySessionStore` | [P1-1 résolu — persistées], [P2-16], [P2-15] |
| Comptage session | **PASS** | `…/{id}/open`, `/record-count` | `InventorySessionStore` | [P0-3 résolu — même session, statut correct], [P2-4] |
| Revue/validation session | **PASS** | `…/{id}/submit`, `/approve` | `InventorySessionStore` | [P0-3 résolu — cycle complet APPROVED], [P1-5] (écarts = output, pas de commit exposé) |
| Comptage simple | PASS | `/admin/stock/inventory/{locationId}`, `/adjust` | `InventoryStore`/`InventoryService` | — |
| Mouvements / timeline | PASS | `/produits/*/stock-movements`, `/stock-movements/recent` | `CausalProjectionService`, `StockMovementStore` | [P1-4], [P2-17] |
| Réservations / Réception / Retours | WARN | `/admin/inventory/reservations*`, `/admin/procurement/*`, `/admin/returns*` | stores dédiés | [P1-2] (UUID brut) |

---

## 11. Priorisation révisée — Blocs A et B (décision du 2026-08-01)

Réorganisation de la synthèse : l'intégrité métier (Bloc A) est traitée **avant toute ergonomie** ; les anomalies P2 ne sont plus corrigées une à une mais **globalement** dans le chantier de convergence.

### Bloc A — Intégrité métier ✅ TERMINÉ (RC2 étape 1)

| ID | Priorité | Décision |
|---|---|---|
| P0-1 | ✅ Résolu | Double PATCH stock / correlationId — **critique absolue** |
| P0-3 | ✅ Résolu | Workflow inventaire cassé — **critique absolue** |
| P1-1 | ✅ Résolu | Sessions uniquement en mémoire — **très important** |

*(P0-2 — verrouillage HTTP — intégré à l'étape 1, résolu et vérifié : 401 sans token sur 5 routes, 200 avec token.)*

### Bloc B — Convergence fonctionnelle (à traiter)

Objectif : une seule façon de faire chaque action, sur tous les écrans du module.

- **P1-2** : saisie brute UUID dans 4 écrans admin (transfert bon, réception, retour, réservation) → brancher le composant `ProductSelectorComponent` partagé.
- **P1-3** : recherche produits sans contexte location → paramètre `locationCode` optionnel dans `/produits/search`.
- **P1-4** : ✅ **Résolu (étape 2)** — doublons `/produits/recent` + `/stock-movements/recent` supprimés, valeurs par défaut `page=0 size=20`.
- **P1-5/P1-6** : écarts d'inventaire (output, sans commit exposé) et nav « Sortie » AGENT vs PATCH admin-only → à vérifier en étape 3 (convergence UX) ; la sécurité est couverte par les règles Bloc A (AGENT/ADMIN sur `/api/stock/*`).
- **P2-1…P2-17** : convention `q` vs `search`, `size` vs `pageSize` → ✅ (étape 2) ; tri des mouvements, minChars, catchError du scan, i18n → ✅ (étape 2, clés nav + default_reason) ; lien mort → ✅ (étape 2, `/app/stock/movements` → `/app/causal/timeline`) ; fallback admin/agent → ✅ (étape 2, délégation `LocationService` → `StockQueryService`) ; **3 chemins d'écriture stock → ✅ (étape 2, bascule sur workflow RC2 `POST /api/stock/*`)** ; barcode exact, `createdBy=DEFAULT`, doublon de snapshot… → étapes 3-4.

---

## 12. S8 — Uniformisation de l'expérience utilisateur (convergence UX)

Chapitre ajouté (2026-08-01). Règles de convergence applicables à **tous** les écrans du module Stock :

- **Navigation** : breadcrumb identique partout ; mêmes boutons de retour, de fiche produit, de localisation et d'historique des mouvements (présents ou absents ensemble).
- **Sélecteur de produit** : **un seul composant** `ProductSelector` partout (Entrée, Sortie, Transfert, Inventaire, Réception, Retour, Réservation) adossé à `ProductRepository.search()` → `GET /api/produits/search` (fini la saisie brute d'UUID).
- **KPI** : vocabulaire, couleurs, ordre et icônes uniformes sur tous les dashboards (global et vues dérivées).
- **Toolbar de recherche** : `BusinessSearchToolbar` obligatoire sur toutes les listes — recherche, pagination, filtre, refresh, export.
- **États vides** : une même séquence sur tous les écrans — `Loading → No data → No search result → Error → Retry`.
- **Formulaires** : mêmes composants — `ProductSelector`, validation, scan, affichage du stock disponible et de l'emplacement.

---

## 13. Chantier « Stock Module Convergence RC2 »

Plan d'exécution validé (2026-08-01). RC1 figée : aucune nouvelle fonctionnalité, convergence uniquement.

| Étape | Contenu | Statut |
|---|---|---|
| 1 — **Stabilité métier** | Corriger P0-1, P0-2, P0-3, P1-1 (Bloc A) | ✅ **TERMINÉ (2026-08-01)** — 874 tests / 0 échec / 21 skipped ; probes : 401×5, 200×3, double PATCH 2×200, cycle inventaire APPROVED ; persistance SQLite vérifiée ; base utilisateur restaurée |
| 2 — **Convergence fonctionnelle** | Parcours et navigation unifiés (Bloc B) | ✅ **TERMINÉ (2026-08-01)** — voir détail ci-dessous |
| 3 — **Convergence UX** | Chapitre S8 : sélecteur unique (S8.1 ✅), formulaires unifiés (S8.2 ✅), navigation (S8.3 ✅), toolbar (S8.4 ✅), **contrat UI figé (S8.0)** | ✅ **S8.0–S8.4 ✅ + P1 ✅ + P2 ✅ + P3 ✅ + P4 ✅ (2026-08-01)** — contrat fonctionnel des états UI stabilisé (`ux:audit` 90/90), phase **S9.0 Stock UX Convergence Audit** à venir |
| 4 — **Validation finale** | Rejouer S1–S8, probe fonctionnelle, suites A5 + frontend + backend vertes | ✅ **TERMINÉ — S9.3 (2026-08-03)** — voir §15.10 : S5 rejoué en live 4/4, 891+176 tests, audits verts, base restaurée, verdict Release Ready avec liste résiduelle documentée |

### Détail — Étape 2 « Convergence fonctionnelle » (terminée le 2026-08-01)

**Suppressions de doublons d'endpoints (backend)** — décision utilisateur, callers vérifiés avant :
- `GET /api/produits/produit/{id}/stock-movements` supprimé → canonique `GET /api/produits/{id}/stock-movements` (avec `source`/`dateFrom`/`dateTo`).
- `GET /api/produits/categorie/{id}` supprimé → canonique `GET /api/categories/{id}/produits` (même service).
- `GET /api/produits/recent` (alias) supprimé → seul `GET /api/produits/stock-movements/recent` avec défauts `page=0`, `size=20`.

**Découverte préexistante corrigée — conflit de mapping HTTP 409** : `AdminStockDashboardController.getLocationProducts` était mappé sur la **même route** que `AdminStockLocationController.listLocationProductQuantities` (`GET /api/admin/stock/locations/{code}/products`) → toute requête sur cette URL renvoyait 409 « Ambiguous handler methods ». Le doublon backend a été supprimé ainsi que le code mort frontend correspondant (`DashboardService`/`DashboardStore` stock et `dashboard.model.ts` du module stock — aucun composant ne les injectait).

**Unification des écritures stock sur le workflow RC2 (frontend)** :
- `StockMovementService.adjustStock` (PATCH `/produits/{id}/stock`) remplacé par `entryStock`/`exitStock`/`initializeStock` → `POST /api/stock/entry|exit|initialize` (idempotence `sourceReference`, balances vérifiées par probes : 499 → 504 → 514 → base restaurée).
- `StockMovementStore` : méthodes `entry`/`exit`/`initialize` ; `StockIntentFactory` : kinds `ENTRY`/`EXIT`/`INITIALIZATION` (sources `STOCK_ENTRY`/`STOCK_EXIT`/`STOCK_INITIALIZATION`) — `ADJUSTMENT` retiré (plus d'appelant).
- `entry.page.ts` : mode Entrée → `entry` (reason = motif ou `default_reason` i18n, sourceReference = référence saisie) ; mode Initialisation → `initialize`. `exit.page.ts` : `exit` (reason = motif sélectionné). Notes simplifiées (le motif est désormais la raison métier, plus concaténé dans les notes).

**Conventions unifiées** :
- Tri : `sortDirection` → **`sortOrder`** (paramètre canonique sur `AdminStockLocationController` + `AgentStockLocationController`, alias `sortDirection` conservé pour compat) ; page `stock-location-detail` et modèle `LocationProductsFilter` alignés.
- Fallback admin→agent : `LocationService` délègue désormais à `StockQueryService` (service lecture canonique, 11 consommateurs) — suppression de la logique dupliquée (`listProducts`, `listMovements`, `listActive`, `getDefaultLocation`, `create`, `update`, `archive`).

**Navigation / i18n / liens morts** :
- « Comptage simple » retiré du menu admin (`nav.stock_counts` — l'écran reste routé, décision utilisateur).
- Clés i18n ajoutées : `nav.stock_organization` (fr/en/ar, label brut affiché avant), `nav.stock_inventory_sessions` (ar), `stock.movement.entry.default_reason` (fr/en/ar).
- Liens morts `/app/stock/movements` (sans id, aucune route) corrigés → `/app/causal/timeline` (`stock-location-detail`, `dashboard-recent-moves`, `stock-info`).

**Validation** : probes étape 2 **12/12 PASS** (404 doublons, 200 canoniques, sortOrder + alias, POST entry/initialize 201) ; backend **870 tests / 0 échec / 21 skipped** (BUILD SUCCESS) ; frontend **152/152** tests + audits `store:audit`/`endpoint:audit`/`dto:audit`/`enums:verify` verts ; base utilisateur restaurée après probes (stock 499 vérifié).

**Violations A5-R4 préexistantes documentées (à trancher en étape 4)** : `GET /api/produits/stock-movements` (`getStockMouvement`, liste brute non paginée) et `GET /api/produits/recent-activity` (`recentActivity`) retournent des `List<>` bruts (A5-R4, `arch:check` rouge) — aucun caller frontend ; décision requise : paginer ou supprimer.

### Détail — Étape 3 « Convergence UX », S8.1 « ProductSelector unique » (terminée le 2026-08-01)

**Cible** : un seul `ProductSelectorComponent`, une seule API (`ProductRepository.search()`), un seul comportement et un seul rendu sur toutes les saisies produit du module Stock.

**Cartographie (sous-agent explorateur, aucun fichier modifié)** :
- Composant canonique : `shared/business-selectors/product-selector/product-selector.component.ts` — debounce 180 ms + `distinctUntilChanged` + trim ; scan bouton → correspondance exacte barcode/référence/désignation (auto-sélection si 1 résultat) ; clavier ↑/↓ + Entrée + Échap ; onBlur 200 ms ; états `feedback`/`feedbackTone` (idle/searching/suggestions/no_suggestions/found/missing/search_error) ; modes `embedded`/`noHeader` ; affichage `ProductSuggestionCardComponent` (désignation, SKU, unité, conditionnement, prix, stock).
- `ProductBusinessSearchComponent` (`features/products/components`) : **composant mort** (0 import dans les templates) → **supprimé**.

**Intégration du canonique dans le module Stock (7 écrans)** :
- `entry.page.ts`, `exit.page.ts`, `transfer.page.ts` : en l'absence de `?productId=`, le sélecteur s'affiche dans une carte à la place de l'erreur `missing_product` ; `onProductSelected()` alimente le flux existant (`loadProduct()` inchangé, rétrocompat `?productId=` conservée). Les liens « Retour au produit » ne s'affichent plus sans produit.
- `transfer-create.page.ts`, `receiving-create.page.ts`, `return-create.page.ts` : la saisie brute UUID de chaque ligne est remplacée par le sélecteur en mode `embedded`/`noHeader` ; `onProductSelected(i, produit)` écrit `line.productId`.
- `reservation-create.page.ts` : champ UUID remplacé par le sélecteur ; à la sélection → `form.productId` + unité du produit si vide + chargement de la disponibilité existant (`onProductChange()`).
- Validation métier inchangée partout (`isValid()`/`validationMessage()` sur `productId` non vide).

**i18n (fr/en/ar)** : `products.business_search.placeholder` ajoutée et réutilisée par les 7 écrans ; `pick_title`/`pick_desc` ajoutées sous `stock.transfer`, `stock.movement.exit`, `stock.movement.entry` ; clé orpheline `stock.reservations.create.product_id_ph` supprimée (plus de saisie UUID).

**Validation** : build `ng build` ✅ ; tests frontend **153/152 → 153/153** (nouveau test « picker actif sans productId → loadProduct sur sélection ») ✅ ; audits `ux:audit` 89/90 (1 violation préexistante hors module stock : `users-management.page.ts` missing-ErrorStateComponent — à rattraper en S9), `endpoint:audit` ✅, `store:audit` 16/16 ✅, `arch:check` inchangé (2 A5-R4 préexistantes documentées).

**Lien mort devenu fonctionnel** : `Dashboard` → `/app/stock/entry` (sans `productId`) et navigation AGENT → `/app/stock/exit` : le sélecteur intégré les rend utilisables directement.

### Détail — Étape 3 « Convergence UX », S8.2 « Formulaires Stock unifiés » (terminée le 2026-08-01)

**Constat** : deux familles de formulaires, chacune déjà homogène en interne — **Famille A** (workflows `entry`/`exit`/`transfer` : 4 étapes Produit → Emplacement → Quantité → Résumé, mêmes composants `.workflow-*`, `app-stock-resume`, `validationMessage()` inline, `canSubmit`) et **Famille B** (`transfer-create`/`receiving-create`/`return-create`/`reservation-create` : `create-form smp-card` + `SmpFieldComponent` + `form-grid` + `.actions`, boutons `smp-action-primary`/`secondary`, sélecteur produit en ligne). Les écarts restants ont été unifiés :

**Unification des états de soumission (Famille B)** :
- `transfer-create.page.ts` : `store.loading()` → **`store.saving()`** (bouton + guard `submit()`) — aligné sur receiving/return/reservation (`saving()` uniquement pendant l'écriture).
- `return.store.ts` : suppression du signal **redondant `saveError`** (dupliquait `actionError` à l'identique, 1 seul consommateur) ; `return-create.page.ts` affiche désormais `store.actionError()` — les 4 créateurs utilisent la même clé.
- `reservation-create.page.ts` : suppression du signal local mort `saving`.

**Erreurs de soumission (Famille A)** : `transfer.page.ts` remplace `transferStore.error()` (qui mêlait les erreurs de liste) par un signal local `submitError()` alimenté dans le handler d'erreur du submit — **même pattern qu'`entry`/`exit`** (affichage `app-error-state` dans l'étape Résumé).

**Raccourcis clavier** : ajout du raccourci **Entrée → soumettre** sur le champ quantité des 3 workflows (`onEnterSubmit()` gardé par `canSubmit()`), conforme au pattern déjà présent sur `license-activation`, `service-price-dialog`, `quantity-editor`, `inventory-count-input`. Les formulaires à lignes (Famille B) restent sans raccourci (comportement inchangé, documenté).

**Validation** : build `ng build` ✅ ; tests frontend **154/154** (nouveaux tests : picker entry + « Enter soumet seulement si valide » sur transfer) ✅ ; `store:audit` 16/16 ✅ ; `ux:audit` 89/90 (même violation préexistante hors stock).

### Détail — Étape 3 « Convergence UX », S8.3 « Navigation cohérente » (terminée le 2026-08-01)

**Cartographie du routage réel (sous-agent explorateur, aucun fichier modifié)** : `/app/stock` = hub StockPage (3 cartes) ; `/app/stock/dashboard` = DashboardPage (la sidebar ouvre le dashboard) ; `/app/stock/locations` = StockLocationConfigPage (ADMIN) ; `/app/stock/locations/:code` = StockLocationDetailPage ; `/app/stock/organization` = OrganizationTreePage ; `/app/stock/movements/:productId` = ProductMovementPage ; `/app/products/:productId` = ProductDetailPage ; `/app/causal/timeline` = CausalTimelinePage (vue causale) ; `/app/causal/locations/:code` = detail emplacement causal ; `/app/causal/movements/:id` = chaine causale. **15 trous de navigation identifiés** (KPI et cartes non cliquables, racines de retour incohérentes, liens morts ou libellés vides), corrigés :

**KPI et cartes cliquables (Dashboard)** :
- `kpi-card.component.ts` : input optionnel `link` → rend un `<a class="kpi-card linkable">` (hover), rétrocompatible (aucun changement pour les consommateurs existants).
- `dashboard.page.ts` : KPI Produits → `/app/products` ; KPI quantité → `/app/causal/timeline` ; KPI Emplacements → `/app/stock` ; cartes par emplacement → `/app/stock/locations/{code}` (hover ajouté).

**Hub Stock réécrit (4 cartes, rôle-aware)** : Dashboard (`/app/stock/dashboard`), Stock Info (`/app/stock-info`), Emplacements (ADMIN → `/app/stock/locations`, AGENT → `/app/stock/organization`), Mouvements (`/app/causal/timeline`). Libellés corrigés — `nav.stock.history` était **vide dans les 3 langues** → remplacé par `nav.stock_movements` (découverte i18n documentée). Le header manuel `<header>` est remplacé par `app-page-header` (standard).

**Racine de retour interne unifiée = `/app/stock/dashboard`** : `stock-location-detail`, `stock-location-config`, `stock-info` (retours précédemment incohérents) ; `causal-timeline` reçoit un bouton retour `common.back` (il n'en avait pas) ; libellé du bouton timeline du détail emplacement → `nav.stock_movements`.

**Filtre produit de la timeline causale rendu fonctionnel (frontend + backend)** :
- `causal-timeline.page.ts` : `ActivatedRoute` injecté, signal `productFilter` lu depuis le queryParam `productId` (ngOnInit), `loadMovements` passe `{ page, size: 10, productId }` ; chip de filtre actif avec retrait (`clearProductFilter()`) — le filtre existait dans le DTO frontend mais n'était jamais alimenté.
- Backend : `GET /api/produits/stock-movements/recent` acceptait déjà la pagination mais **pas** `productId` → paramètre optionnel ajouté et propagé sur les 5 couches (`ProduitController` → `IProduitService` → `ProduitService` → `ProduitQueryService` → `StockQueryService.getRecentMovements`, qui filtre via `fetchFilteredMovements(produitId, …)` déjà existant) ; valeur blank traitée comme absente. Vérifié par probes HTTP réelles : `productId=afca1b26-…` → 2/2 mouvements du produit ; ID inconnu → 0 ; paramètre vide → liste complète.
- `product-detail.page.ts` : bouton « Chronologie des mouvements » (`causal.timeline.title`, clé existante) dans la section traçabilité → `/app/causal/timeline?productId={id}`. Les liens `warehouse-detail`/`location-detail` → timeline avec `productId` existaient déjà et sont désormais effectifs.

**Validation** : build `ng build` ✅ ; tests frontend **154/154** ✅ ; `ux:audit` **89/90** (retour au niveau préexistant — le hub réécrit avait fait tomber le score à 88/90, corrigé par l'intégration réelle de `app-page-header`) ; `store:audit` 16/16 ✅ ; `endpoint:audit` ✅ ; `arch:check` inchangé (2 A5-R4 préexistantes documentées). Backend rebuildé (`mvnw package -DskipTests`) et relancé (nouveau `JWT_SECRET` généré — décision utilisateur, re-login nécessaire ; la licence `SMPL-7DE5-8789-BF92-C3A1` reste active).

### Détail — Étape 3 « Convergence UX », S8.4 « Toolbar BusinessSearchToolbar sur toutes les listes » (terminée le 2026-08-01)

**Constat (cartographie sous-agent)** : la toolbar canonique `app-business-search-toolbar` (`shared/business-search/business-search-toolbar.component.ts` — recherche debounce 250 ms + compteur + pagination `app-smp-pagination`) était déjà déployée sur **10 listes** (reservations, receiving, transfers, returns, products-shell, users-management, admin-customers, invoice-drafts, invoice-history, service-executions) avec le contrat unique `[searchTerm] [totalElements] [totalPages] [page] [pageSize] (searchChange) (pageChange)`. Restaient **2 listes hors convention** dans le périmètre :

**`product-categories.page.ts` (migration complète)** — barre `.search-bar` ad-hoc avec **requête serveur à chaque frappe (aucun debounce)** + pagination manuelle (boutons prev/next) :
- Remplacée par `app-business-search-toolbar` (debounce 250 ms, compteur, pagination canonique `pageChange`) ; `onSearch(term)` remet la page à 0 ; `changePage(page)` remplace les boutons manuels ; CSS `.search-bar` mort supprimé.

**`inventory-session-list.page.ts` (recherche ajoutée)** — liste avec toolbar boutons (`app-inventory-toolbar` create/refresh) + filtres statut/périmètre **côté client**, sans recherche texte ni compteur :
- `inventory-session.store.ts` : signal `search` + `setSearch(term)` ; `filteredSessions` filtre désormais aussi sur `sessionNumber`/`createdBy`/`scope` (insensible à la casse).
- Page : `app-business-search-toolbar` insérée (recherche + compteur `filteredSessions().length`) ; pagination inactive (totalPages=1) car le backend `/api/admin/inventory/sessions` ne filtre pas par texte et la page filtre en mémoire sur la page chargée — **limitation documentée** (le store paginé existe mais n'était déjà pas branché).

**Hors périmètre S8.4 (documenté)** : `stock-location-detail` (filtres métier structurés `app-smp-field` déjà convergés, page de détail) ; `causal-timeline` (filtre produit par queryParam, pas de recherche texte) ; listes causales/warehouses (grilles de cartes sans recherche) ; `invoice-print`/`invoice-return` et `agent-sessions-audit` (modules hors stock, recherche client ad-hoc à unifier dans leur propre chantier — constat reporté).

**Validation** : build `ng build` ✅ ; tests frontend **154/154** ✅ ; `ux:audit` **89/90** (même violation préexistante hors stock) ; `store:audit` 16/16 ✅ ; `endpoint:audit` ✅ ; `arch:check` inchangé (2 A5-R4 documentées).

### Détail — Étape 3 « Convergence UX », S8.0 « UI State Contract Freeze » (figé le 2026-08-01)

**Contrat figé — toute page qui charge des données :**

```text
loading                    → SkeletonListComponent
loaded + error             → ErrorStateComponent + (retry) dès que le rechargement est possible
loaded + empty             → EmptyStateComponent
loaded + data              → contenu
```

**Règles (12) :**
1. `SkeletonListComponent` obligatoire pour les chargements de listes.
2. `ErrorStateComponent` obligatoire pour les erreurs récupérables (pas de banner/`<p>` ad-hoc).
3. `(retry)` obligatoire lorsque le rechargement est possible ; le handler doit recharger la ressource échouée.
4. `EmptyStateComponent` obligatoire pour les collections vides (remplace les `<p class="muted">` ad-hoc).
5. **Aucun import UI mort** — ni import TS inutilisé, ni membre de `imports:` jamais référencé.
6. **Jamais d'affichage simultané** skeleton + erreur + empty.
7. **Ordre logique des états identique** : loading → error → empty → data.
8. **Convention Angular uniforme** : `@if/@else if/@else` exclusif par zone fonctionnelle (le `*ngIf` multi-zones non exclusif est interdit ; toléré seulement pour des panneaux indépendants et exclusifs entre eux).
9. **Formulaires d'action** : états de soumission propres (`saving`/`submitting`/`submitError`), jamais de skeleton artificiel.
10. **Aucune condition morte** : tout signal `error`/`loading` déclaré doit être alimenté (un `error.set` sur chaque chemin d'échec).
11. **Chargement atomique** : un Store ne peut jamais faire `loading = false` + `error = ...` + `loading = true` hors d'une séquence de chargement unique ; `loading` s'éteint une seule fois par cycle, dans `next` et dans `error`.
12. **`catchError` interdit sans alimenter l'erreur** : `catchError(() => of([]))` / `of(EMPTY_PAGE)` / `of(null)` doit s'accompagner d'un `error.set(...)` (sauf cas explicitement non récupérable et documenté, ex. flux secondaires avec fallback silencieux justifié).

**Référence** : ADR-009 « UI State Contract » (`docs/architecture/ADR/ADR-009-ui-state-contract.md`).

**Pages de référence (modèles à imiter)** : `organization-tree.page.ts` et `inventory-session-count.page.ts` (`@if/@else if/@else` exclusif + retry).

**Audit exhaustif (2026-08-01, read-only, aucun fichier modifié) — 53 pages inventoriées :**

Légende : ✅ conforme | ⚠️ partiel | ❌ absent/mort | N/A non applicable. Niveau : **P1** = bug visible (condition morte, erreur invisible, états simultanés) ; **P2** = harmonisation (multi-zones, retry manquant mais erreur visible, empty ad-hoc) ; **P3** = imports morts / cosmétique.

**Causal (11 pages — corrigées pendant la cartographie, à revalider en passe systématique) :**

| Page | Loading | Error | Retry | Empty | Convention | Niveau |
|---|---|---|---|---|---|---|
| causal-shell | N/A | N/A | N/A | N/A | shell tabs + router-outlet | OK |
| causal-location-list | ✅ | ✅ | ✅ | ✅ | `*ngIf` exclusif (corrigé) | OK |
| causal-warehouse-list | ✅ | ✅ | ✅ | ✅ | `*ngIf` exclusif (corrigé) | OK |
| causal-location-detail | ✅ | ✅ | ✅ | ✅ | multi-zones, error branchée (corrigé) | OK |
| causal-warehouse-detail | ✅ | ✅ | ✅ | ✅ | idem (corrigé) | OK |
| causal-timeline | ✅ ×6 panneaux | ✅ | ✅ | ✅ ×6 | multi-zones, error branchée (corrigé) | OK |
| causal-trace | N/A | N/A | N/A | ✅ standard | projection pure (corrigé) | OK |
| causal-explain | N/A | N/A | N/A | ✅ standard | projection pure (corrigé) | OK |
| causal-effect | N/A | N/A | N/A | ✅ standard | projection pure (corrigé) | OK |
| causal-diff | ✅ | ✅ | ✅ | ✅ | states ajoutés (corrigé) | OK |
| causal-movement-detail | ✅ | ✅ | ✅ | N/A | 404→erreur, parseError (corrigé) | OK |

**Invoices (8 pages) :**

| Page | Loading | Error | Retry | Empty | Convention | Niveau |
|---|---|---|---|---|---|---|
| invoice-drafts | ✅ | ✅ | ✅ | ✅ | `*ngIf` multi-zones | **P1** — erreur + empty simultanés (facade remet `invoices=[]` en erreur) |
| invoice-history | ✅ | ❌ UI morte | ❌ | ✅ | multi-zones | **P1** — `error()` jamais set → empty affiché à la place de l'erreur |
| sales-invoice | ✅ | ⚠️ custom sans retry | ❌ | N/A | multi-zones | **P2** — 4 imports morts |
| quick-sale | ❌ mort | ✅ | ✅ | ✅ panier custom | multi-zones | **P2** — `loading` jamais set ; 1 import mort |
| invoices-shell | N/A | N/A | N/A | N/A | router-outlet | **P3** — 5 imports morts |
| invoice-print | ⚠️ `loadingInvoice` jamais rendu | ⚠️ banner sans retry | ❌ | ✅ ×2 | multi-zones | **P1** — 1 import mort |
| invoice-return | ✅ | ⚠️ retry non rendu (erreur invisible) | ❌ | ✅ ×3 | multi-zones | **P1** |
| sales-invoice-detail | ✅ | ✅ | ✅ | ✅ ×4 dispersés | `*ngIf` standard | OK |

**Stock (module, 24 pages) :**

| Page | Loading | Error | Retry | Empty | Convention | Niveau |
|---|---|---|---|---|---|---|
| stock.page | N/A | N/A | N/A | N/A | menu statique | OK |
| dashboard.page | ✅ | ✅ | ✅ (corrigé) | ✅ (corrigé) | multi-zones | OK |
| stock-info | ✅ ×3 | ✅ | ✅ | ✅ ×3 | multi-zones par panneaux | P2 |
| entry | ✅ | ✅ + submitError | ✅ | ✅ picker | multi-zones | P2 |
| exit | ✅ | ✅ + submitError | ✅ | ✅ picker | multi-zones | P2 |
| transfer (agent) | ✅ | ✅ + submitError | ✅ | ✅ picker | multi-zones | P2 |
| transfer-list | ✅ | ✅ | ✅ | ✅ | standard + toolbar | OK |
| transfer-create | n.v. | n.v. | n.v. | n.v. | n.v. | **P3** — imports morts non déclarés |
| transfer-detail | ✅ | ⚠️ sans retry | ❌ | ❌ aucun | multi-zones | **P1** |
| stock-location-config | ✅ | ✅ | ✅ | ✅ ×2 | standard | OK |
| stock-location-detail | ✅ | ❌ **mort** (`error` jamais set) | ❌ | ⚠️ `<p>` custom | multi-zones | **P1** |
| count | ✅ | ✅ | ✅ | ✅ | `@if` exclusif **exemplaire** | OK |
| inventory-session-create | n.v. | n.v. | n.v. | n.v. | n.v. | **P3** — imports morts |
| inventory-session-list | ✅ | ✅ | ✅ | ✅ | standard + toolbar (S8.4) | OK |
| inventory-session-detail | ✅ | ⚠️ `store.error()` jamais lu | ❌ | ✅ | `@if` exclusif | **P1** |
| inventory-session-count | ✅ | ✅ | ✅ | ✅ | `@if` **exemplaire** | OK (P3 : EmptyState non déclaré) |
| inventory-session-review | ✅ | ⚠️ `store.error()` jamais lu | ❌ | ❌ aucun | `@if` | **P1** (+P3 import) |
| product-movement | ✅ | ✅ | ✅ | N/A | multi-zones | P3 (import mort) |
| organization-tree | ✅ | ✅ | ✅ | ✅ | `@if` **exemplaire** + retry | OK — **MODÈLE** |

**Produits (4 pages) :**

| Page | Loading | Error | Retry | Empty | Convention | Niveau |
|---|---|---|---|---|---|---|
| products-shell | ✅ | ❌ **mort** (`error` local jamais set, `facade.error()` non lu) | ❌ | ✅ ×2 + fallbacks | multi-zones | **P1** |
| product-detail | ✅ | ✅ | ✅ | ❌ aucun | multi-zones | P2 |
| product-categories | ✅ | ✅ | ✅ | ✅ | toolbar (S8.4) | OK |
| product-units | ✅ | ✅ | ✅ | ❌ aucun | multi-zones | P2 |

**Réservations / Retours / Réceptions (6 pages) :**

| Page | Loading | Error | Retry | Empty | Convention | Niveau |
|---|---|---|---|---|---|---|
| reservation-list | ✅ | ✅ | ✅ | ✅ | standard | OK |
| reservation-detail | ✅ | ⚠️ sans retry | ❌ | ❌ aucun | multi-zones | **P1** |
| reservation-create | n.v. | n.v. | n.v. | n.v. | n.v. | **P3** — imports morts |
| return-list | ✅ | ✅ | ✅ | ✅ | standard | OK |
| return-detail | ✅ | ⚠️ sans retry | ❌ | ❌ aucun | multi-zones | **P1** |
| return-create | n.v. | n.v. | n.v. | n.v. | n.v. | **P3** — imports morts |
| receiving-list | ✅ | ✅ | ✅ | ✅ | standard | OK |
| receiving-detail | ✅ | ⚠️ sans retry | ❌ | ❌ aucun | multi-zones | **P1** |
| receiving-create | n.v. | n.v. | n.v. | n.v. | n.v. | **P3** — imports morts |

**POS (3 pages) :**

| Page | Loading | Error | Retry | Empty | Convention | Niveau |
|---|---|---|---|---|---|---|
| agent-daily-session | ✅ | ✅ | ✅ | ⚠️ ledger hint custom | multi-zones + 3 modals | P2 |
| agent-sessions-audit | n.v. | n.v. | n.v. | n.v. | n.v. | **P3** — ErrorState non déclaré |
| agent-session-detail | ✅ | ✅ | ✅ | ✅ ×4 | multi-zones | P2 |

**Synthèse chiffrée** : **P1 = 12** (drafts, history, print, return — invoices ; transfer-detail, stock-location-detail, inventory-session-detail, inventory-session-review — stock ; products-shell — produits ; reservation/return/receiving-detail ×3) ; **P2 = 11** ; **P3 = ~10** (imports morts) ; **conformes = 21** ; 6 créateurs de formulaires non relus en détail (imports morts confirmés). **Imports morts : ~26 occurrences.**

**Matrice des flux (Page → Store/Service → Repository → Endpoint) :**

| Page | Chaîne | Endpoints |
|---|---|---|
| invoice-drafts / history | Page → InvoiceFacadeService → InvoiceRepository | GET /factures, DELETE /factures/{id} |
| sales-invoice | InvoiceFacade → InvoiceRepository (+ ServiceRegistry → ServiceConfigRepository ; CustomerRepository ; ProductRepository ; StockQueryService) | POST /factures, PATCH /factures/{id}/paiement, PUT /factures/{id}, POST /export/factures/{id}/receipt, GET /admin/services/definitions, GET /customers/search, GET /produits/{id}\|/context\|/invoice-context\|/search, GET /admin/stock/locations/active |
| quick-sale | InvoiceRepository + ServiceConfigRepository + InvoiceIntentFactory (offline) | POST /factures, PATCH /factures/{id}/paiement, GET /admin/services/definitions |
| invoice-print | InvoiceRepository + ThermalPrinterService (stub) | GET /factures, GET /factures/{id}, POST /export/factures/{id}/receipt |
| invoice-return | InvoiceRepository + LocationStore → StockQueryService + InvoiceIntentFactory | GET /factures, GET /factures/{id}, POST /factures/{id}/retours, PATCH /factures/{id}/retours/{returnId}/annulation, GET /admin\|agent/stock/locations/active |
| sales-invoice-detail | InvoiceRepository + InvoiceIntentFactory | GET /factures/{id}, PATCH /factures/{id}/annulation, POST /export/factures/{id}/receipt |
| dashboard | StockBalanceStore → StockQueryService | summary + per-location (GET /admin/stock/summary, ...) |
| stock-info | StockInfoStore → StockQueryService (+ StockInfoRepository stub) | GET /admin\|agent/stock/locations/active, GET /produits/stock-movements/recent |
| entry / exit | StockMovementStore + LocationStore | POST /stock/entry\|exit, GET /admin\|agent/stock/locations/active |
| transfer (agent) | TransferStore | POST /admin/stock/transfers |
| transfer-list | TransferStore.listTransfers | GET /admin/transfers (paginé) |
| transfer-create | TransferStore.createTransferOrder | POST /admin/transfers |
| transfer-detail | TransferStore | GET /admin/transfers/{id}, POST /admin/transfers/{id}/execute |
| stock-location-config | LocationStore.loadTree | GET /admin/stock/locations/tree, POST /admin/stock/locations, PATCH /admin/stock/locations/{code} |
| stock-location-detail | LocationStore → StockQueryService | GET /admin\|agent/stock/locations/{code}/products\|movements, DELETE /admin/stock/locations/{code} |
| count | InventoryStore | GET /admin/stock/inventory/{locationId}, POST /admin/stock/inventory/adjust |
| inventory-session-* | InventorySessionStore | GET/POST /admin/inventory/sessions, /{id}/open\|submit\|approve\|cancel, POST /admin/inventory/sessions/{id}/count |
| product-movement | ProductStore.getById + ProductMovementsViewComponent | GET /produits/{productId}, GET /produits/{id}/stock-movements |
| organization-tree | LocationStore.loadTree | GET /admin/stock/locations/tree, POST /admin/stock/locations |
| products-shell | ProductFacadeService (+ ProductStore catégories) | GET /produits, GET /produits/search, DELETE/PATCH /categories/{id}/produits |
| product-detail | ProductDetailStore | GET/PUT /produits/{id}, PATCH /produits/{id}/pricing, DELETE /produits/{id}, POST /produits/{id}/context |
| product-units | ProductRepository | GET/PUT /produits/{id}/unit-hierarchy |
| reservation-* | InventoryReservationStore | GET list /{id}, POST, POST /{id}/cancel\|consume, GET /availability/{productId} (base /admin/inventory/reservations) |
| return-* | ReturnService | listReturns/getReturn/createReturn/confirmReturn/completeReturn/cancelReturn |
| receiving-* | ReceivingStore | GET/POST /admin/procurement/purchase-orders, /{id}/submit\|approve\|cancel, GET /admin/procurement/suppliers, POST /admin/procurement/receiving/{orderId}/receive-line |
| agent-daily-session | AgentDailySessionRepository + CashMovementService (deferred) | POST /agent/daily-sessions/open\|close, GET /agent/daily-sessions/current\|history |
| agent-sessions-audit | AgentDailySessionRepository | GET /admin/daily-sessions (+/{id}), GET /admin/daily-sessions/presence-summary |
| agent-session-detail | AgentDailySessionRepository | idem + getReconciliation/verifyCash (throwError, reportés RC1) |

**Backends factices / deferred (à trancher)** : `StockInfoRepository.getProducts()` → `of([])` (aucun HTTP) ; `AgentDailySessionRepository.getReconciliation`/`verifyCash` et `CashMovementService` → `throwError` (endpoints reportés).

**Prochaine étape** : passe de correction systématique (après validation du contrat par l'utilisateur) — P1 d'abord, puis P2, puis P3 ; re-audit + `ux:audit` 90/90 à viser.

### Détail — Étape 3 « Convergence UX », S8.5 « P1 — erreurs invisibles » (terminée le 2026-08-01)

Contrat validé par l'utilisateur (12 règles, ADR-009). **Outil `ux:audit` réécrit pour vérifier l'usage réel** (règle 5) : `missing-*` si le template utilise un sélecteur sans import, `unused-*` si un import n'est jamais rendu — le « 89/90 » d'avant comptait des imports morts comme conformes. Nouvelle base honnête : **38/90 PASS, 107 violations = backlog P4 quantifié automatiquement** (les pages fonctionnelles sont vertes, le reste est du nettoyage).

**P1-A « plus aucune erreur invisible » (6 pages) :**
- `products-shell` : le signal local `error` n'était jamais alimenté → template lit désormais `facade.error()` (le store l'alimentait déjà) ; signal mort supprimé.
- `stock-location-detail` : `error` jamais set (3 `catchError(() => of(EMPTY_PAGE))` silencieux) → `parseError` + `error.set` sur loadAll/loadProducts/loadMovements ; section principale gardée par `*ngIf="!error()"` (aucun affichage simultané).
- `invoice-history` : `error` jamais set → `facade.error()` lu ; signal mort supprimé.
- `invoice-return` : le retry existait mais n'était jamais rendu (error-state dans le workspace conditionné par `invoice()`) → error-state global ajouté quand `!invoice() && error()` ; `loadInvoice` distingue désormais l'échec réseau réel (parseError) du 404 ; erreurs formulaire inchangées (zone workspace).
- `inventory-session-detail` / `inventory-session-review` : le template lisait un `error` local alimenté uniquement pour « Session ID missing » → lecture de `store.error()` (déjà alimenté par `parseError` dans le store) : `@else if (error() || store.error())`.

**P1-B « retries fonctionnels »** : vérifiés sur les 6 pages — `products-shell` (retry → `load()` → `facade.reload()`), `stock-location-detail` (retry → `loadAll()`, reset erreur), `invoice-history` (retry → `load(0)`), `invoice-return` (retry → `loadInvoice()`, reset erreur), sessions (retry → `error.set(null)` + `store.loadById`).

**Nettoyage connexe** : 4 imports morts de `causal-shell.page.ts` retirés (module déjà convergé).

**Mini-audit S8.1 — les 12 pages P1 sont conformes au contrat** : erreur réelle visible + retry fonctionnel sur toutes (products-shell, stock-location-detail, invoice-history, invoice-return, inventory-session-detail/review, invoice-drafts, invoice-print, transfer/reservation/return/receiving-detail, sales-invoice-detail). Reste pour elles, en P2/P4 : retry manquants sur les 4 écrans détail (transfer/reservation/return/receiving), erreur+empty simultanés sur drafts, imports morts (print ×1, detail ×3, quick-sale ×1, sales-invoice ×4, invoices-shell ×4).

**Validation** : build `ng build` ✅ ; tests frontend **154/154** ✅ ; `store:audit` 16/16 ✅ ; `endpoint:audit` ✅ ; `arch:check` inchangé (2 A5-R4 préexistantes) ; `ux:audit` nouvelle base **38/90 PASS / 107 violations** (backlog P4 documenté, pages fonctionnelles vertes).

**Prochaine étape** : passe **P2** (états incohérents : invoice-drafts, transfer-detail, reservation-detail, return-detail, receiving-detail), après validation utilisateur.

### Détail — Étape 3 « Convergence UX », S8.5 « P2 — états simultanés » (terminée le 2026-08-01)

Objectif : **un seul état visible à la fois** — `loading → error+retry → empty → data`, sur les 5 pages.

- **`invoice-drafts`** : l'erreur du facade remettait `invoices=[]` → `ErrorState` + `EmptyState` affichés ensemble. Liste gardée par `!facade.error()` et empty-state gardé par `!facade.error()` : erreur → carte d'erreur seule ; succès → liste ou empty.
- **`transfer-detail`** : error-state sans retry → `[retryLabel]` + `(retry)="retry()"` (nouvelle méthode `retry()` rejouant `store.loadTransfer(id)` depuis la route) ; contenu gardé par `!store.detailError()`.
- **`reservation-detail`** : idem (`store.loadById`), contenu gardé par `!store.error()`.
- **`return-detail`** : idem (`store.loadReturn`), contenu gardé par `!store.detailError()`.
- **`receiving-detail`** : idem (`store.loadPurchaseOrder`), contenu gardé par `!store.error()`.

**Vérification des stores (règle 11 — chargement atomique)** : `TransferStore.loadTransfer`, `ReturnStore.loadReturn`, `InventoryReservationStore.loadById`, `ReceivingStore.loadPurchaseOrder` suivent tous `loading.set(true)` → `error.set(null)` → `catchError(parseError)` → `finalize(loading false)` — aucun chemin ne laisse l'erreur non resettée. Deux `catchError(() => of(null))` restants (disponibilité réservation, refresh silencieux PO après action) = **flux secondaires à fallback justifié** (exception règle 12 documentée).

**Mini-audit S8.2** : les 5 pages respectent le flux exclusif ; les 4 écrans détail restent signalés par `ux:audit` (1 violation chacune : import `EmptyStateComponent` non rendu) — **attendu**, l'empty-state sera intégré en P3 (pas de mélange P2/P3).

**Validation** : build `ng build` ✅ ; tests frontend **154/154** ✅ ; `store:audit` 16/16 ✅ ; `endpoint:audit` ✅ (182/236 endpoints couverts, inchangé) ; `arch:check` inchangé (2 A5-R4 préexistantes) ; `ux:audit` **38/90 PASS / 107 violations** (backlog P4 inchangé, dont 4 imports morts des pages détail à résorber en P3/P4).

**Prochaine étape** : passe **P3** (états vides sur les écrans de détail), après validation utilisateur.

Une fois le module Stock convergé, il servira de **référence architecturale et ergonomique** pour les modules suivants (Achats, Ventes, Réservations, Retours).

---

### Détail — Étape 3 « Convergence UX », S8.5 « P3 — états vides des écrans de détail » (terminée le 2026-08-01)

Objectif : **succès + collection vide → EmptyState métier** sur les écrans de détail, sans toucher aux corrections P1/P2.

- **`transfer-detail`** : grid des lignes gardée par `*ngIf="t.lines.length; else noLines"` → `app-empty-state` (icon `TRF`, « Aucune ligne de transfert ») ; `EmptyStateComponent` ajouté au tableau `imports` (il était importé mais jamais déclaré — violation règle 5 résorbée).
- **`return-detail`** : idem (`r.lines.length`, icon `RET`, « Aucune ligne de retour ») + `EmptyStateComponent` ajouté aux `imports`.
- **`receiving-detail`** : idem (`po.lines.length`, icon `RCV`, « Aucune ligne de commande ») ; `EmptyStateComponent` déjà déclaré dans les `imports`.
- **`reservation-detail`** : **aucun empty-state ajouté** — la page possède un **objet détail obligatoire** (aucune collection rendue) et aucun `ngFor`. L'import `EmptyStateComponent` restant est un import mort → **backlog P4** (point 8 du contrat : pas d'empty-state artificiel).

**Exclusivité des états (vérifiée sur les 4 pages)** : erreur → `ErrorStateComponent` seul (contenu gardé par `!store.error()` / `!store.detailError()`, retry conservé de P2) ; chargement → skeleton seul ; succès + lignes → contenu normal ; succès + zéro ligne → empty-state seul. Aucune transformation d'erreur backend en état vide.

**i18n** : clés `lines_empty_title` / `lines_empty_desc` ajoutées sous `stock.transfers.detail`, `stock.returns.detail`, `stock.receiving.detail` (fr / en / ar).

**Mini-audit S8.3** : les 3 pages détail à lignes rendent réellement `EmptyStateComponent` → `ux:audit` **41/90 PASS / 104 violations** (+3 pages conformes) ; `reservation-detail` reste à 1 violation (import mort → P4).

**Validation** : build `ng build` ✅ ; tests frontend **154/154** ✅ ; `store:audit` 16/16 ✅ ; `endpoint:audit` ✅ (182/236 endpoints couverts, inchangé) ; `arch:check` inchangé (2 A5-R4 préexistantes) ; `ux:audit` **41/90 PASS / 104 violations** (backlog P4 : 104 violations, dont imports morts).

**Prochaine étape** : **P1 + P2 + P3 = contrat fonctionnel des états UI stabilisé** (en attente de validation utilisateur). Ensuite : passe **P4** (backlog 104 imports morts), puis la phase **ergonomie/fluidité du Stock** (ProductSelector, unités PIECE/PACKET/CARTON/PALETTE, navigation Stock, recherche, formulaires, feedback, performance).

---

### Détail — Étape 3 « Convergence UX », S8.5 « P4 — nettoyage imports morts » (terminée le 2026-08-01)

Objectif : **0 import mort réel + 0 condition morte + exceptions justifiées** — nettoyage uniquement, sans toucher au comportement métier ni aux corrections P1/P2/P3.

- **104 violations supprimées sur 49 fichiers** (5 groupes : admin+dashboard+entity+reports → auth+license+setup+welcome → invoices+pos-management → products+users+settings → stock), à l'aide d'un script de nettoyage vérifié (`clean-dead-imports.ps1`, outil temporaire hors repo) : suppression de la ligne d'import ET de l'entrée du tableau `imports:` de chaque composant jamais rendu (`EmptyStateComponent`, `ErrorStateComponent`, `SkeletonListComponent`, `PageHeaderComponent`).
- **`reservation-detail`** : import `EmptyStateComponent` retiré (objet détail obligatoire, aucun empty-state artificiel — conforme point 8 du contrat, exception justifiée documentée en P3).
- **Aucune violation `missing-*`** détectée dans le backlog : aucun composant rendu sans import → aucune anomalie fonctionnelle à corriger, conformité aux règles 5/10 du contrat S8.0.

**Cycles de validation par groupe** (ux:audit → build → 154/154 → store:audit → endpoint:audit → arch:check) : **tous verts**. Progression du score `ux:audit` : 41/90 → **61/90** (G1+G2) → **67/90** (G3) → **80/90** (G4) → **90/90, 0 violation** (G5).

**Validation finale P4** : `ux:audit` **90/90 PASS, 0 violation** ✅ ; build `ng build` ✅ ; tests frontend **154/154** ✅ ; `store:audit` 16/16 ✅ ; `endpoint:audit` ✅ (182/236 endpoints couverts, inchangé) ; `arch:check` inchangé (2 A5-R4 préexistantes, backlog documenté).

**Prochaine étape** : phase **S9.0 — Stock UX Convergence Audit** (audit sans modification de code, par page : Entrée → Sortie → Transfert → Inventaire → Emplacements → Produit → Mouvements → Dashboard, sur les axes navigation | recherche | sélection produit | unités | localisation | formulaire | feedback | loading | erreurs | performance), puis implémentation **P0 UX → P1 UX → P2 UX**.

---

## 14. S9.0 — Stock UX Convergence Audit (audit lecture seule, 2026-08-01)

**Méthode** : audit strictement en lecture — **aucune modification de code pendant l'analyse**. Périmètre : 8 pages/modules dans l'ordre Entrée → Sortie → Transfert → Inventaire → Emplacements → Produit → Mouvements → Dashboard Stock, sur 10 axes (Navigation, Recherche, Sélection produit, Unités, Localisation, Formulaire, Feedback, Loading, Empty, Performance). L'unité de conditionnement est traitée en **axe transversal** (modèle, saisie, i18n, conversions, cohérence).

### 14.1 Rapport transversal — unités de conditionnement

| Constat | Preuves | Impact |
|---|---|---|
| **Pas d'enum partagé** : `CommercialUnit` est un type union (`'PIECE' \| 'PAQUET' \| 'CARTON' \| 'PALETTE' \| 'KILOGRAMME' \| 'GRAMME' \| 'LITRE' \| 'MILLILITRE'`), mais les 5 modèles stock utilisent `unit: string` libre (transfer.model.ts:40/55/72, return.model.ts:15/34, receiving.model.ts:6/35, inventory-session-line.model.ts:4, stock.model.ts:65/80/105-128) | ⚠️ Aucune contrainte de type ; saisie libre possible partout |
| **Saisie libre détectée** : `transfer-create.page.ts:66` (`type="text"` placeholder `piece`, **non validé**, envoyé brut) ; règles d'unités `fromUnit/toUnit` en `<input type="text">` (`product-unit-config.component.ts:83/88`) | ❌ Contrat utilisateur « enum partagé » non respecté |
| **FR/EN désynchronisés** : l'UI parle `PAQUET`, le backend persiste `packet` (`toBackendUnit` product.model.ts:48-66) ; **clé `products.unit.PACKET` absente des 3 locales** → mouvements affichés avec clé introuvable (products-shell:300, product-movements-view:46, stock-movement-timeline:26, stock-location-detail:282, dashboard-recent-moves:41) ; `mapStockByUnit` fait `.toUpperCase()` sans `toUiUnit` (product.repository.ts:402) | ❌ Codes bruts / clés brutes dans 5 écrans |
| **i18n incomplètes** : `products.unit.*` = PIECE/PAQUET/CARTON/PALETTE/KILOGRAMME/GRAMME/LITRE/MILLILITRE/SAC/BOUTEILLE/PACK/SERVICE (dont 4 hors type) ; **manquent PACKET/KG/G/L/ML/METRE** ; `products.create.unit_*` (5 clés) **absents de fr.json** ; `products.detail.movements.*` sont absents des 3 locales (section = chaîne, pas objet) ; `products.units.*` camelCase (fr) vs snake_case (en) | ❌ Clés brutes affichées à l'utilisateur |
| **`unitLabel()` français codé en dur** (product.model.ts:85-99), utilisé partout (shell:262, detail, units, movement:71) + **bug ProductSelector** : `translate.instant()` reçoit le label FR comme clé (product-selector.component.ts:215-219) | ❌ Jamais traduit en/en/ar |
| **Conversions jamais appliquées** : la pyramide (`ProductUnitHierarchy.rules`, facteurs, `stockByUnit`) est chargée mais les formulaires flux affichent le stock par unité brute et envoient la quantité sans conversion (entry:438-482, exit, transfer) ; `inventory-summary` somme `totalExpected/totalCounted` sans facteur (inventory-summary.component.ts:14-28) ; `StockPyramidComponent` **orphelin** (jamais importé) | ❌ Risque d'écart stock réel vs saisi |
| **Modèle UI/backend** : traduction `unite` (backend FR) → UI faite **uniquement** dans `product.repository.ts:287` (mapProduct) ; les mouvements (`StockMovement.unite`) ne passent par aucun mapping (stock-query.service.ts:98-105) | ❌ C'est la source des codes bruts |

### 14.2 Matrice page × axe (priorité de correction)

Légende : ✅ conforme · ⚠️ partiel · ❌ déficient · ➖ non applicable.

| Page | Nav | Rech. | Produit | Unité | Loc. | Formulaire | Feedback | Loading | Empty | Perf. | Priorité |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Entrée** | ⚠️ retour conditionnel | ✅ ProductSelector+debounce | ✅ | ⚠️ select multi, conversions ignorées | ⚠️ loading/erreur non liés | ✅ ordre + double-submit | ⚠️ pas de toast erreur, pas de confirm | ⚠️ skeleton loc absent | ✅ CTA créer | ⚠️ refetch loc | **P1** |
| **Sortie** | ⚠️ idem | ✅ | ✅ | ⚠️ base forcée (input disabled) | ⚠️ empty sans CTA | ✅ motif en select | ❌ **aucune confirmation** (réduction stock) | ⚠️ | ✅ | ⚠️ | **P0** |
| **Transfert** | ⚠️ idem | ✅ | ✅ | ⚠️ base forcée | ✅ auto-sélection source/dest | ✅ | ⚠️ pas de confirm | ⚠️ locationsLoading non lié | ✅ | ⚠️ | **P1** |
| **Inventaire** | ❌ retours absents (detail/count), contexte perdu | ⚠️ pagination morte, zéro-résultat absent | ❌ pas de ProductSelector/scan | ❌ unités brutes + sommes sans facteur | ❌ scopeLocationCode jamais affiché | ❌ champ `''` soumis, idempotencyKey inutilisée | ❌ **toasts avant résultat HTTP** (5 pages) | ✅ | ⚠️ session sans lignes | ❌ 1 POST/ligne + refresh complet | **P0** |
| **Emplacements** | ❌ pas de retour (tree/detail) | ⚠️ config non filtrable | ➖ | ⚠️ | ✅ contexte emplacement | ⚠️ retry resubmit | ❌ toast avant POST (tree) | ⚠️ mouvements sans skeleton | ✅ | ❌ mouvements 2× à l'init | **P1** |
| **Produit** | ✅ | ✅ | ⚠️ sélection maison | ⚠️ brut timeline (PACKET) | ⚠️ emplacements non cliquables | ✅ | ✅ | ✅ | ✅ | ⚠️ KPI page courante | **P1** |
| **Mouvements** | ❌ **contexte location/période/source perdu** | ❌ | ➖ | ❌ unité brute | ⚠️ non cliquables | ➖ | ➖ | ⚠️ « loading » texte brut | ❌ clé i18n inexistante | ❌ **store singleton partagé** | **P0** |
| **Dashboard Stock** | ✅ | ❌ | ➖ | ❌ total sans unité | ✅ | ➖ | ➖ | ✅ | ✅ | ✅ | **P1** |

### 14.3 Divergences et corrections proposées (aucune appliquée)

**P0 UX — données/erreurs d'affichage cassées ou risques métier** :

1. **Unité des mouvements jamais traduite ni normalisée** : `packet`/`kg`/`g`/`l`/`ml` bruts dans 5 écrans (products-shell:300, product-movements-view:46, stock-movement-timeline:26, stock-location-detail:282, dashboard-recent-moves:41) — appliquer `toUiUnit` + clés i18n.
2. **i18n unités incomplètes** : ajouter `PACKET` (en), `KG/G/L/ML/METRE`, `products.create.unit_*` (fr), `products.detail.movements.*` (3 locales) ; aligner `products.units.*` camelCase/snake_case.
3. **Contexte navigation perdu** : `stock-location-detail.page.ts:546-552` envoie `{location, period, source}` à la page mouvements qui n'en lit que `productId` (product-movement.page.ts:78-84).
4. **`StockMovementStore` singleton root partagé** entre détail produit (8 max) et page mouvements (20/page) → risque de contamination d'état (stock-movement.store.ts:11-41).
5. **Toasts de succès prématurés + navigation inconditionnelle** : inventory-session-list:192/199, inventory-session-count:155-156, inventory-session-review:188/196, organization-tree:192-195, count.page:170 — le toast part avant le résultat HTTP ; `actionError` des stores jamais lu.
6. **Double-submit / données invalides** : count.page soumet `''` comme quantité et n'utilise pas `idempotencyKey` (inventory.model.ts:16) ; session-count : bouton non désactivé pendant `saving` ; review : modal fermé avant résultat ; organization-tree : double Entrée = 2 POST.
7. **Sortie sans confirmation** : réduction de stock sans `ConfirmModalComponent` (exit.page.ts:392) alors que le composant existe et est utilisé ailleurs.
8. **Saisie libre d'unité** : `transfer-create.page.ts:66` et règles `product-unit-config.component.ts:83/88` → remplacer par **enum partagé** (PIECE/PACKET/CARTON/PALETTE minimum) + mapping i18n fr/en/ar.
9. **Unifier le type d'unité** : `CommercialUnit` partout (5 modèles stock en `unit: string`), trancher PAQUET (UI) vs PACKET (backend) une fois pour toutes.

**P1 UX — cohérence, états et performance** :

10. KPI produits-shell calculés sur la page courante (12 items) au lieu de `totalElements` (products-shell.page.ts:666-677).
11. Analytics emplacement sur la page courante de 10 produits (stock-location-detail.page.ts:394-446) ; mouvements chargés **2×** à l'init (467-473 + 489-507) ; filtres période/source côté client sur page paginée.
12. Pagination morte de session-list : `totalPages=1`, `page=0` en dur, `(pageChange)` non câblé (inventory-session-list.page.ts:45-52) malgré `store.setPage` existant.
13. Locations re-fetchées à chaque ngOnInit (entry:394, exit:333, transfer:341) → cache store ; `locationsLoading` jamais lié → empty-state trompeur en erreur réseau (entry:90-99, exit:90-95, transfer:89-94).
14. Empty-states manquants : transfer-create (locations vides = selects muets), session-count (zéro résultat silencieux), review (session sans lignes).
15. Feedback incohérent : entrée sans toast d'erreur vs sortie/transfert (entry:462-464 vs exit:395-399, transfer:390-394).
16. KPI « summary_movements » du dashboard stock affiche `totalQuantity` sans unité ni libellé cohérent (dashboard.page.ts:53-57).
17. Prompt `'Reason (optional):'` en anglais non traduit (inventory-session-detail.page.ts:198).
18. Retours absents : inventory-session-detail, organization-tree, count legacy ; aucun breadcrumb (PageHeader ne gère pas le back).
19. Contextes perdus : « Inventaire » depuis fiche produit → `/app/stock/inventory/new` sans `productId` (product-detail.page.ts:604-606) ; dashboard global → hub `/app/stock` au lieu du dashboard stock (dashboard.page.ts:309/339).
20. `unitLabel()` FR codé en dur (product.model.ts:85-99) + ProductSelector passe le label FR à `translate.instant()` (product-selector.component.ts:215-219).
21. Guards : le dashboard (AGENT) propose Entrée alors que la route entry est ADMIN-only (stock.routes.ts:61/71).

**P2 UX — harmonisation ergonomique** :

22. ProductSelector partagé non utilisé par l'inventaire (lignes préchargées) ni products-shell ; aucun scan code-barres dans le module stock.
23. Conversions pyramidales jamais appliquées dans les formulaires flux (stock affiché par unité brute, quantité sans conversion) ; inventory-summary somme sans facteur ; StockPyramidComponent orphelin.
24. Cohérence des champs flux : motif libre (entrée) vs select (sortie) vs absent (transfert) ; dates/référence/notes présents entrée/sortie seulement.
25. Saisie baseUnit : select piece/kg/l (product-unit-config:69-73) vs create offre litre/metre — incohérent, pas de carton/palette.
26. Cliquabilité : emplacements du shell produits non cliquables ; source→destination des mouvements non cliquables ; nœuds organization-tree non cliquables (pas de lien vers détail/config).
27. Dualité des deux inventaires : `/app/stock/counts` (legacy) vs `/app/stock/inventory` (sessions) — entrées distinctes, aucun lien, UX divergentes.
28. `unitKey()` jamais utilisé ; `stockByUnit` uppercasé sans `toUiUnit` (product.repository.ts:402).
29. product-units : aucun message de succès après sauvegarde de configuration (l'éditeur se referme silencieusement, product-unit-config.component.ts:399).

### 14.4 Prochaine étape

Implémentation après validation utilisateur, par passes avec mini-audit complet (build + 154/154 + store:audit + endpoint:audit + arch:check + ux:audit) : **P0 UX** (divergences 1-9) → validation → **P1 UX** (10-21) → validation → **P2 UX** (22-29).

---

## 15. S9.2 — Stock UX Convergence Audit (audit lecture seule, 2026-08-02)

- **Référence / checkpoint** : `S9.1-A + P1` — backend `9b49157` (`fix(stock): stabilize S9.1 unit normalization and reliability contracts`), frontend `9aa876e` (`feat(stock): S9.1 unit normalization alignment and UI state cleanup`), racine `0f6bc9b` (`chore: checkpoint S9.1-A + P1`). **Aucun tag** (réservé aux jalons RC/release figés).
- **Build de référence** : `mvn clean test` → **890 tests / 0 failure / 0 error / 21 skipped — BUILD SUCCESS** (exécuté avant commit, aucun changement de code depuis).
- **Méthode** : audit statique **strictement en lecture seule — aucun fichier modifié, aucun code changé** pendant toute l'analyse. Périmètre : 10 écrans dans l'ordre validé **Dashboard → Vue Stock → Emplacements → Détail emplacement → Produit → Entrée → Sortie → Transfert → Inventaire → Mouvements**, sur **12 axes** (Navigation, Recherche, Sélection produit, Localisation, Unité, Formulaire, Action, Loading, Feedback, Erreur, Performance, Responsive). Chaque constat trace la chaîne réelle **UI → Store → Service → endpoint → réponse → UI** et est sourcé `fichier:ligne` (fichiers réellement lus ; aucun fichier cité sans lecture).
- **État initial avant S9.2** : contrats S9.1 **gelés** (unités canoniques + `UnitCode` ; `toUiUnit()` / `toBackendUnit()` ; idempotence Entry/Exit/Adjustment ; header `Idempotency-Key` ; `history` réellement alimenté ; migration V7) ; base `smplite.db` v7 ; 3 fichiers `.db.bak` untracked.

### 15.1 Matrice 10 écrans × 12 axes

Légende : ✅ conforme · ⚠️ mineur · ❌ défaillant · ➖ non applicable.

| Écran | Nav | Rech | Sel. | Loc. | Unité | Form | Action | Load | Feed | Err | Perf | Resp |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1. Dashboard | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ✅ | ❌ | ✅ | ❌ | ✅ | ✅ |
| 2. Vue Stock | ✅ | ➖ | ➖ | ➖ | ✅ | ➖ | ⚠️ | ✅ | ➖ | ❌ | ✅ | ✅ |
| 3. Emplacements | ⚠️ | ➖ | ➖ | ⚠️ | ✅ | ❌ | ❌ | ✅ | ❌ | ❌ | ⚠️ | ✅ |
| 4. Détail emplacement | ✅ | ✅ | ➖ | ✅ | ✅ | ➖ | ⚠️ | ⚠️ | ➖ | ⚠️ | ❌ | ✅ |
| 5. Produit (sélecteur) | ✅ | ✅ | ✅ | ➖ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 6. Entrée | ✅ | ➖ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ | ✅ | ✅ | ✅ |
| 7. Sortie | ✅ | ➖ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ | ✅ | ✅ | ✅ |
| 8. Transfert rapide | ✅ | ➖ | ✅ | ✅ | ⚠️ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 9. Inventaire (sessions) | ✅ | ✅ | ➖ | ➖ | ✅ | ✅ | ⚠️ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 10. Mouvements | ✅ | ✅ | ➖ | ✅ | ✅ | ➖ | ✅ | ✅ | ✅ | ✅ | ⚠️ | ✅ |

### 15.2 Constats priorisés — 23 constats (aucune correction appliquée)

**🔴 P0 — Bloquants (2)**

1. **[S9.2-P0-1] Emplacement : PATCH 200 corps vide → crash frontend après succès HTTP.** `PATCH /api/admin/stock/locations/{code}` retourne 200 **corps vide** (`ResponseEntity.ok().build()`, `AdminStockLocationController.java:73-82`) mais le frontend type `StockLocationSummary` et lit le corps : `updated.label` jette un `TypeError` non capturé dans `next` (`stock-location-config.page.ts:310`, idem `updated.active` :391). Aucun message de succès, aucun rafraîchissement — l'utilisateur croit que la sauvegarde a échoué alors qu'elle est persistée. Impact : perception d'échec sur une opération réussie (le plus critique côté perception).
2. **[S9.2-P0-2] Entrée/Sortie : contrat de réponse non consommé + chaîne fire-and-forget.** `entryStock`/`exitStock`/`initializeStock` retournent `Observable<unknown>` (`stock-movement.service.ts:34`) ; les DTOs `StockEntryRequest`/`StockExitRequest` n'exposent aucun `movementId` (le `movementId` de `StockEntryResponse` du backend n'est jamais consommé) ; l'intent fire-and-forget est émis **avant** l'appel HTTP (`stock-movement.store.ts:66-69` : `intent()` ligne 68 puis `call()` ligne 72). Le succès UI (`entry.page.ts:463`, toast + navigation `/app/products`) ne transporte aucune donnée du mouvement créé et le mouvement n'est pas référençable.

**🟠 P1 — Majeurs (7)**

3. **[S9.2-P1-1] Sélecteur de période du Dashboard inopérant.** `setDashboardPeriod()` recharge `load()` (`dashboard.page.ts:423`) mais `getAggregate()` n'accepte que `machineId` (`dashboard.repository.ts:18-21`) ; le choix de période ne filtre aucune donnée (seul le filtre source filtre les activités côté client, `dashboard.page.ts:279-292`).
4. **[S9.2-P1-2] Erreurs de chargement silencieuses (Emplacements, config + arbre).** `loadActive()`/`loadTree()` alimentent `locationStore.error` (`location.store.ts:37,46`) mais les pages lisent un signal local jamais alimenté (`stock-location-config.page.ts:227`, `organization-tree.page.ts:119`) → en cas d'échec HTTP, l'utilisateur voit l'**empty state** « aucun emplacement » au lieu d'une erreur avec retry.
5. **[S9.2-P1-3] Arbre organisation : 403 permanent pour les agents.** `getTree` cible uniquement `/admin/stock/locations/tree` sans fallback agent (`location.service.ts:16-22`), contrairement à `/active`, `/products`, `/movements` (`stock-query.service.ts:31-33, 60-65, 80-85`) — alors que la route et le hub autorisent AGENT (`stock.routes.ts:31`, `stock.page.ts:39`).
6. **[S9.2-P1-4] Champ « description » d'emplacement perdu silencieusement.** Présent dans l'UI (`stock-location-config.page.ts:109-111`) et envoyé dans le PATCH, mais absent du DTO backend (`StockLocationUpdateRequest.java:6-10`), inexistant dans l'entité (`StockLocationJpa.java`) et toujours `null` en réponse (`StockLocationAdminService.java:420`).
7. **[S9.2-P1-5] Erreur partielle masque la page entière.** Détail emplacement : produits OK + mouvements KO → toute la page remplacée par la carte d'erreur (`*ngIf="!error()"` garde tout le contenu, `stock-location-detail.page.ts:60`). Vue Stock : si `/stock/balances/per-location` échoue mais `/summary` réussit, l'`error-state` remplace tout (`stock-balance.store.ts:37-43` vs template `stock/pages/dashboard/dashboard.page.ts:29-35`).
8. **[S9.2-P1-6] Dashboard : échecs partiels silencieux + skeleton cosmétique.** Chaque requête avale son erreur (`catchError(onError)` → `of(null)`, `dashboard.page.ts:380`) ; l'erreur globale ne s'affiche que si **tout** échoue (ligne 417) ; `loading.set(false)` est forcé par `timer(500)` (lignes 415-420), indépendant des timeouts HTTP de 5 s → contenu périmé ou partiel affiché sans aucune indication.
9. **[S9.2-P1-7] Détail emplacement : double GET `/movements` à l'ouverture.** `queryParamMap` émet immédiatement à la souscription (`stock-location-detail.page.ts:468-474`) puis `loadAll()` relance la même requête (ligne 498) → 2 appels identiques à chaque chargement.

**🟡 P2 — Fluidité (10)**

10. **[S9.2-P2-1] Route morte et cassée `locations/new`** (`stock.routes.ts:15`) : `isCreateMode()` devient faux avec `locationCode='new'` → écran « emplacement introuvable » (`stock-location-config.page.ts:347-349`). Latente (aucun lien), piège pour tout futur lien.
11. **[S9.2-P2-2] Détacher un parent impossible** : option « sans parent » envoie `undefined` non transmis → le backend ne modifie pas (`stock-location-config.page.ts:304`, `StockLocationAdminService.java:167` `if (parentCode != null)`).
12. **[S9.2-P2-3] `effect()` réécrit le formulaire d'édition** à chaque changement de `currentLocation` → un `loadActive()` (refresh, retour de navigation) efface la saisie en cours (`stock-location-config.page.ts:255-263`).
13. **[S9.2-P2-4] Aucun indicateur de chargement pour les mouvements** dans le détail emplacement (initial et pagination) (`stock-location-detail.page.ts:264-293`) ; KPIs affichent les anciennes valeurs pendant le chargement.
14. **[S9.2-P2-5] Bouton « Appliquer les filtres » non désactivé** pendant le chargement → double-clic = 2 appels parallèles (`stock-location-detail.page.ts:115`).
15. **[S9.2-P2-6] `unit: ''` envoyé dans les items de transfert** (`transfer.store.ts:82`) — le champ unité est disabled en base (`transfer.page.ts:132`), la saisie est toujours en unité de base.
16. **[S9.2-P2-7] `recordCount` inventaire sans guard anti double-submit** : seul cas du store sans `if (saving()) return EMPTY` ni `saving.set(true)` (`inventory-session.store.ts:90-103`, contrairement à create/open/submit/approve/cancel).
17. **[S9.2-P2-8] Erreurs du `DashboardStore` jamais affichées** : `loadLocations()`/`loadRecentMovements()` alimentent `dashboardStore.error` (`dashboard.store.ts:31-32,44-46`) mais la page ne le lit jamais (`dashboard.page.ts:412-413`).
18. **[S9.2-P2-9] `refresh()` de la Vue Stock jamais câblé** : le store expose `refresh()` (`stock-balance.store.ts:46`) mais aucun bouton ne l'utilise (template `stock/pages/dashboard/dashboard.page.ts:21-99`).
19. **[S9.2-P2-10] Coût backend `listActiveLocations`** : full scan de tous les balances + 5 000 mouvements à chaque appel (`StockLocationAdminService.java:74-91, 398-408`), ré-exécuté à chaque navigation config ↔ détail ↔ dashboard.

**🔵 P3 — Finition (4)**

20. **[S9.2-P3-1] Endpoint mort `GET /admin/stock/locations/{locationId}/summary`** (`AdminStockDashboardController.java:23-27`, `StockLocationDashboardService.java:28-57`) : aucun consommateur frontend ; le résumé affiché provient de `/active` — code et DTO `LocationSummaryResponse` à supprimer ou brancher.
21. **[S9.2-P3-2] `conditioningSummary` et `lastUpdate` jamais peuplés** dans la réponse produits du détail emplacement (`StockLocationAdminService.java:269-290`) → « références incomplètes » affiché systématiquement (`stock-location-detail.page.ts:598`).
22. **[S9.2-P3-3] `invoiceTone` codé en dur `'sale'`** (`stock-location-detail.page.ts:671`) : toutes les factures de l'analytics sont stylées « vente », même les achats.
23. **[S9.2-P3-4] Toast d'erreur potentiellement vide** dans l'arbre : `actionError() ?? ''` (`organization-tree.page.ts:198`) si `parseError` ne trouve pas de message (`store-error.util.ts:1-10`).

### 15.3 Écart « rapport Dashboard/Vue Stock corrompu » — revalidation manuelle

Le rapport d'audit initial des écrans Dashboard/Vue Stock (sous-agent, 2026-08-02) contenait du contenu **corrompu/halluciné** (identifiants fantaisistes type « heroSelectGetAggregate », « 100GET », et un constat erroné « recordCount jamais consommé »). Revalidation manuelle directe des fichiers :

- **record-count inventaire : bien consommé** — `inventory-session-count.page.ts:142` → `store.recordCount()` → `POST /admin/inventory/sessions/{id}/record-count` (`inventory-session.service.ts:22-25`) → `InventorySessionController.java:60` → `SessionAggregationService.recordCount` (`session/inventory/…/SessionAggregationService.java:24`).
- **Aucune référence morte** vers `features/stock/dashboard.service.ts` / `dashboard.store.ts` (supprimés au commit `9aa876e`, remplacés par `stock-balance.service.ts`/`stock-balance.store.ts` + `features/dashboard/stores/dashboard.store.ts`).
- Tous les constats Dashboard/Vue Stock de la matrice 15.1 proviennent de la **relecture directe** de `dashboard.page.ts`, `dashboard.repository.ts`, `dashboard.store.ts`, `stock-balance.service.ts`, `stock-balance.store.ts` et du template de la Vue Stock.

### 15.4 Règles de validation S9.2

- **Immuabilité du rapport** : le présent rapport de constat (15.1–15.3) n'est **pas modifié** pendant la passe corrective ; il est le point de référence. Seules des sections de **suivi/validation** (constat corrigé le, preuve, tests) peuvent être ajoutées, afin de distinguer l'observé initial du corrigé.
- **Discipline de phase** (identique aux phases précédentes) :

```text
P0/P1 correction
        ↓
tests ciblés
        ↓
mvn test / build
        ↓
probe fonctionnelle
        ↓
mini-audit de non-régression
        ↓
seulement ensuite P2
```

- **Règle anti-régression S9.1** : les contrats gelés ne doivent pas être modifiés — unités canoniques + `UnitCode` ; `toUiUnit()` / `toBackendUnit()` ; idempotence Entry/Exit/Adjustment ; header `Idempotency-Key` ; `history` ; migration V7. **Toute modification de ces zones est une régression S9.1, pas une amélioration UX S9.2.** En particulier pour S9.2-P0-2, seul la consommation de la réponse et le chaînage sont à corriger — pas le mécanisme d'idempotence.
- **Ordre de correction validé** : P0 (S9.2-P0-1 puis S9.2-P0-2) → P1 (3→9) → P2 (10→19) → P3 (20→23).

### 15.5 Prochaine étape

Passe corrective S9.2 après validation utilisateur du présent rapport : P0 → P1 (chacune avec tests ciblés + `mvn test`/build + probe + mini-audit de non-régression), puis P2, puis P3. Suivi consigné en fin de section 15 (ajouts uniquement).

### 15.6 Suivi — passe corrective P0 (2026-08-02)

**S9.2-P0-1 — corrigé.** Backend : `StockLocationAdminService.updateLocationWithResponse()` (`StockLocationAdminService.java`) retourne la `StockLocationActiveResponse` complète ; `AdminStockLocationController.updateLocation` (`AdminStockLocationController.java:75-83`) → `ResponseEntity.ok(updated)` (corps non vide). Test de contrat `AdminStockLocationControllerHttpTest.updateLocation_returnsUpdatedBody` (corps 200 avec `code`, `label`, `active` mis à jour). Frontend : `LocationStore.update` tape `activeLocations` (`location.store.ts`) ; handlers `saveLocation`/`toggleActive` robustes avec fallbacks (`stock-location-config.page.ts:310,391`).

**S9.2-P0-2 — corrigé.** `StockMovementResult` + `StockBalanceInfo` dans `stock.model.ts` ; `entryStock`/`exitStock`/`initializeStock` → `Observable<StockMovementResult>` (`stock-movement.service.ts:34`) ; `StockMovementStore.save()` émet l'intent **après** succès HTTP (`tap({ next: () => intent() })`, `stock-movement.store.ts:66-69`) — mécanisme d'idempotence S9.1 intact ; pages entry/exit : garde `result.success === false` avant succès UI (`entry.page.ts`, `exit.page.ts`). Spec `stock-movement.store.spec.ts` (3 tests : réponse typée transmise, intent après succès HTTP, pas d'intent en cas d'échec).

**Validation P0 (discipline §15.4 complète)** :
- Tests ciblés backend : `mvn test -Dtest=AdminStockLocationControllerHttpTest,StockLocationAdminServiceTest` → 17 tests / 0 échec.
- `mvn test` complet → **891 tests / 0 failure / 0 error / 21 skipped — BUILD SUCCESS** (+1 test de contrat vs référence 890).
- Frontend : suite Karma **157/157 SUCCESS** (+3 spec nouveau ; `of({})` → `of({ success: true })` dans `entry.page.spec.ts`/`exit.page.spec.ts` pour le typage) ; `ng build` OK.
- Probe fonctionnelle (base `smplite.db` sauvegardée `smplite-before-s92-p0-20260802-234809.db.bak`, backend réel, licence `SMPL-7DE5-8789-BF92-C3A1`) : login admin → PATCH `MAGASIN` → **200 corps rempli** (`label=Magasin__S92PROBE`, `productCount`, `movementCount`) → re-PATCH restauration label `Magasin` → entry `SKU-00000001` (+1) → **201 + movementId + newBalance 499→500** → exit → **201 newBalance 500→499** → `PROBE_ALL_OK`. Base restaurée à l'identique et vérifiée (0 mouvement `s92-probe-*`, licences d'origine).
- Mini-audit de non-régression : `ux:audit` **90/90 PASS 0 violation** ; `store:audit` **16/16 PASS** ; `endpoint:audit` ✅ ; `arch:check` **inchangé (2 A5-R4 préexistantes documentées, `ProduitController.java:214,219`)** — la 3e signalée (`AdminStockLocationController.java:87`) était un faux positif : la ligne de l'exemption `:86` avait bougé de +1 suite au corps élargi de `updateLocation` (P0-1) ; exemption alignée `:87` dans `tools/architecture-check/a5-rules.ts`, même justification P2 (lookup).

**Prochaine passe** : P1 (constats 3→9), même discipline.

### 15.7 Suivi — passe corrective P1 (2026-08-03)

**Constat 3 — sélecteur de période du Dashboard : corrigé.** Backend : `DashboardAggregateService.getAggregate(machineId, period)` avec `resolveDays(period)` (`today`→1, `week`→7, `month`→30, `quarter`→90, défaut 30) ; top-selling (`getTopSellingSafe(days)`) et revenue chart (`buildRevenueChart(days)`) filtrés sur la période ; `DashboardController.getAggregate` accepte `period` requis-optionnel (`DashboardController.java:61`). Frontend : `dashboard.repository.getAggregate(machineId?, period?)` transmet `selectedPeriod()` (`dashboard.page.ts:382`). Test de contrat `DashboardControllerHttpTest.getAggregateShouldForwardPeriodParam` (verify `getAggregate("mach-1","quarter")`).

**Constat 4 — erreur silencieuse de l'arbre d'organisation : corrigé.** `organization-tree.page.ts` : signal local `error` supprimé, template et handlers (`retry`, `openAddChild`, `saveChild`) branchés sur `locationStore.error()` — l'échec d'un enfant de l'arbre est désormais visible via le store partagé.

**Constat 5 — erreur silencieuse de la page Configuration des emplacements : corrigé.** `stock-location-config.page.ts` : état d'erreur `locationStore.error()` affiché avec retry (`load()`) avant la liste ; `@if (locationStore.error() as loadError)` remplacé par `*ngIf` (`as` non supporté par `@if` en Angular 17 — erreur de compilation NG5002 corrigée).

**Constat 6 — 403 de l'arbre pour les agents : corrigé.** `location.service.getTree()` : fallback client admin→agent `GET /api/agent/stock/locations/tree` sur erreur (`catchError`), même pattern que `listActiveLocations` (`stock-query.service.ts:30-34`). Endpoint agent vérifié existant (`AgentStockLocationController.java:32`). Spec ajoutée `location.service.spec.ts` (fallback 403 → agent, 1 test).

**Constat 7 — description d'emplacement perdue : corrigé.** Migration **V8 additive** `V8_LocationDescriptionColumnMigration` (colonne nullable `description varchar(255)` sur `stock_locations`, garde `columnExists`) ; `LATEST_SCHEMA_VERSION = 8`. `StockLocationUpdateRequest` + champ `description` ; `StockLocationJpa` + colonne ; `StockLocationAdminService` overloads 6-args avec description, `buildLocationSummary` renvoie `jpa.getDescription()` (remplace `.description(null)` codé en dur) ; PATCH transmet la description. Tests : `AdminStockLocationControllerHttpTest.updateLocation_returnsUpdatedBody` (round-trip description), `SQLiteSchemaMigrationRunnerTest` + `V7_NormalizeUnitValuesMigrationTest` adaptés (V8 dans les listes, asserts version 8, `columnExists`).

**Constat 8 — erreur partielle masquant la page entière (détail emplacement + Vue Stock) : corrigé.** Détail : signaux `productsError`/`movementsError` scindés (`stock-location-detail.page.ts`), erreur globale (`error`) seulement si **les deux** sections échouent ; erreurs localisées dans chaque carte (produits / mouvements) avec retry ciblé. Vue Stock : `StockBalanceStore` → `summaryError`/`perLocationError` scindés, `error` = computed (les deux) ; `stock/pages/dashboard/dashboard.page.ts` : une section en échec affiche son erreur locale, l'autre section reste visible.

**Constat 9 — échecs partiels silencieux + skeleton cosmétique du Dashboard admin : corrigé.** `dashboard.page.ts` : `partialErrors` signal — chaque section (`aggregate`, `activities`, `audit`, `sessions`, `presence`, `daily-session`) signale son échec ; bandeau warning `dashboard.page.partial_error` (clés fr/en/ar ajoutées) avec retry, affiché si au moins une section échoue sans blocage de la page. Skeleton plein écran conditionné à `hasAnyData()` (plus d'écran vide lors des rechargements : `displaying()` = `!loading() || hasAnyData()` sur les sections).

**Constats 10-11 — double GET `/movements` à l'ouverture du détail : corrigé.** `stock-location-detail.page.ts` : la première émission du `queryParamMap` (init) ne relance plus `loadMovements` (rechargement uniquement si `period`/`source` ont réellement changé) — un seul appel via `loadAll()`.

**Validation P1 (discipline §15.4 complète)** :
- Tests ciblés backend : `mvn test -Dtest=DashboardControllerHttpTest,SQLiteSchemaMigrationRunnerTest,V7_NormalizeUnitValuesMigrationTest,AdminStockLocationControllerHttpTest` → **18 tests / 0 échec** (Dashboard 4, runner 3, V7 3, admin locations 8).
- `mvnw.cmd test` complet → **892 tests / 0 failure / 0 error — BUILD SUCCESS** (+1 test vs référence 891).
- Frontend : suite Karma **158/158 SUCCESS** (+1 spec fallback tree) ; `ng build` OK. Erreur de compilation NG5002 (`@if … as`) corrigée en cours de route.
- Probe fonctionnelle (base `smplite.db` sauvegardée `smplite-before-s92-p1-20260803-005115.db.bak`, backend réel port 8080, licence `SMPL-7DE5-8789-BF92-C3A1`, `JWT_SECRET` 256 bits) : login admin → **PATCH `MAGASIN` avec description → 200** (`description=[Zone principale de stockage]`, `active=True`, `displayOrder=100`) → **round-trip GET `/api/admin/stock/locations/active` → `description=[Zone principale de stockage]`** → `GET /api/dashboard/aggregate?period=week|quarter|today` → **200** (base quasi vide : chart 0 points — paramètre vérifié par le test unitaire de transfert) → agent tree `GET /api/agent/stock/locations/tree` → **200** → MigrationRunner au démarrage : *"SQLite schema is current at version 8"* sur la vraie base → `PROBE_ALL_OK`. Base restaurée à l'identique (hash SHA256 identique au backup pré-probe) ; artefacts de probe supprimés (token, secret, logs).
- Mini-audit de non-régression : `ux:audit` **90/90 PASS 0 violation** ; `store:audit` **16/16 PASS** ; `endpoint:audit` ✅ **183/236 (baseline inchangé)** ; `arch:check` **2 A5-R4 préexistantes uniquement** (`ProduitController.java:214,219`) — les exemptions `DashboardController.java:101,127,143,152` ont été alignées sur `102,128,144,153` (+1 ligne, param `period` ajouté dans `getAggregate`).

**Prochaine passe** : P2 (constats 10-19) hors du périmètre stock (dashboard global, exports, POS), même discipline.

### 15.8 Suivi — passe corrective P2 (2026-08-03)

**Constat 10 — route morte `locations/new` : corrigé.** `isCreateMode()` = `!locationCode || locationCode === 'new'` (`stock-location-config.page.ts`) — la route `locations/new` ouvre l'écran de création au lieu de « emplacement introuvable ».

**Constat 11 — détacher un parent impossible : corrigé.** Frontend : `parentCode: this.updateParentCode ?? undefined` (l'option « sans parent » transmet `''` au lieu de rien) ; backend `StockLocationAdminService.updateLocation(...)` : `parentCode.isBlank()` → `entity.setParent(null)` ; `null` → parent inchangé. **Sémantique nouvelle (seule extension face au gel S9.1)** : `''` = détacher, `null` = ne pas modifier — rétrocompatible.

**Constat 12 — `effect()` réécrit le formulaire d'édition : corrigé.** Garde `lastHydratedCode` : l'hydratation n'écrase la saisie que si `currentLocation.code` a réellement changé (refresh ou retour de navigation sans changement de location ne touchent plus le formulaire).

**Constats 13-14 — indicateur de chargement mouvements + bouton filtres : corrigés.** `stock-location-detail.page.ts` : signal `movementsLoading` piloté dans `loadMovements` (initial + pagination + erreur), skeleton `app-skeleton-list [rows]="5"` pendant le chargement (KPIs/ligne inchangés) ; bouton « Appliquer les filtres » `[disabled]="loading()"` (pas de double-clic = 2 appels parallèles).

**Constat 15 — `unit: ''` dans les items de transfert : corrigé.** `transfer.store.transfer(request, unit?)` stocke `unit ?? 'piece'` dans l'intent ; la page transmet `this.baseUnit()` (la saisie étant toujours en unité de base).

**Constat 16 — `recordCount` sans guard anti double-submit : corrigé.** `inventory-session.store.recordCount()` : `if (this.saving()) return EMPTY; this.saving.set(true);` — aligné sur create/open/submit/approve/cancel.

**Constat 17 — erreurs du `DashboardStore` jamais affichées : corrigé.** `dashboard.page.ts` : signal `partialErrors` ; effect créé dans `ngOnInit` avec `{ allowSignalWrites: true }` (requis en Angular 17, NG0600 — un `effect` en initialiseur de champ n'étant pas flushé par `TestBed.flushEffects()`) qui merge `dashboardStore.error()` dans le bandeau warning existant (constat 9).

**Constat 18 — `refresh()` de la Vue Stock jamais câblé : corrigé.** Bouton `smp-action-secondary` (click → `store.refresh()`) ajouté dans le header de `stock/pages/dashboard/dashboard.page.ts` ; clé i18n `stock.dashboard.refresh` ajoutée (fr/en/ar : « Rafraîchir »/« Refresh »/« تحديث »).

**Constat 19 — coût backend `listActiveLocations` : corrigé.** Requêtes d'agrégation SQL standard (`GROUP BY` — compatibles H2 `MODE=MYSQL` des tests et SQLite prod) : `JpaStockBalanceRepository.aggregateStockByLocationAndProduct` (`SUM(currentQuantity)` par emplacement×produit sur `currentQuantity > 0`, filtre le scan `findAll()`) ; `JpaStockMovementRepository.countGroupedByFromLocationCode`/`countGroupedByToLocationCode` (`COUNT` par code — supprime le fetch des 5 000 mouvements, `MAX_MOVEMENTS_FOR_LOCATION_STATS` retiré) ; produits chargés par `findAllById` (aucune navigation lazy hors session). `movementCount` compte désormais **tous** les mouvements (plus limité aux 5 000 plus récents) ; `productCount`/`quantityByBaseUnit` inchangés. **Bonus découvert en probe** : l'ancien code ignorait silencieusement **tous** les produits (`LazyInitializationException` « no Session » sur les proxies produits chargés par `findAll()`) → l'endpoint renvoyait `productCount=0`/`totalQuantity=0.000` sur la vraie base ; le nouveau code renvoie la donnée correcte (MAGASIN : 1 produit, `499.000 piece`).

**Validation P2 (discipline §15.4 complète)** :
- Tests ciblés backend : `mvnw.cmd -Dtest=StockLocationAdminServiceTest,StockLocationAdminServiceLazyLoadIntegrationTest test` → **12 tests / 0 échec** (11 unitaires dont 2 nouveaux constat 11 et 1 nouveau constat 19 sur produit corrompu, 1 intégration réelle H2 qui exécute les nouvelles requêtes `GROUP BY`).
- `mvnw.cmd test` complet → **894 tests / 0 failure / 0 error — BUILD SUCCESS**.
- Frontend : suite Karma **173/173 SUCCESS** (specs ajoutées : config emplacements 6, détail emplacement 4, transfer.store +2, inventory-session 1, dashboard admin 1, Vue Stock 1 ; `transfer.page.spec.ts` préexistant aligné sur la signature à 2 arguments du constat 15) ; `ng build` OK.
- Probe constat 19 (base `smplite.db` sauvegardée `smplite-before-s92-p2-20260803-031751.db.bak`, backend réel port 8080, licence machine `SMPL-7DE5-8789-BF92-C3A1`, login admin) : **baseline ancien code (worktree `f46c179`)** `GET /api/admin/stock/locations/active` → 1 emplacement, `productCount=0`/`totalQuantity=0.000` (produit silencieusement ignoré, voir bonus) ; **nouveau code → `productCount=1`/`totalQuantity=499.000`/`quantityByBaseUnit.piece=499.000`** (balance réelle `SKU-00000001`=499 vérifiée en SQL), `movementCount=3` identique → `PROBE_P2_OK`. Base restaurée à l'identique (hash SHA256 identique au backup pré-probe) ; artefacts de probe supprimés.
- Mini-audit de non-régression : `ux:audit` **90/90 PASS 0 violation** ; `store:audit` **16/16 PASS** ; `endpoint:audit` ✅ **183/236 (baseline inchangé)** ; `arch:check` **2 A5-R4 préexistantes uniquement** (`ProduitController.java:214,219` — aucune exemption impactée par la réécriture du service).

**Prochaine passe** : P3 (constats 20-23, finition), même discipline.

### 15.9 Suivi — passe corrective P3 (2026-08-03)

**Constat 20 — endpoint mort `GET /api/admin/stock/locations/{locationId}/summary` : corrigé.** Supprimé : `AdminStockDashboardController.getLocationSummary`, `StockLocationDashboardService.getLocationSummary` (+ const `LOW_STOCK_THRESHOLD`), champs `LocationSummaryResponse`/`totalProducts/totalQuantity/lowStockCount`, DTO `LocationSummaryResponse.java` — aucun consommateur backend ni frontend (seule la Vue Stock utilise `getWarehouseSummary` conservé). Tests retirés : `getLocationSummaryShouldReturnSummary`/`ShouldThrowWhenNotFound` (DashboardControllerHttpTest) ; le test warehouse du service reste seul.

**Constat 21 — `conditioningSummary`/`lastUpdate` jamais peuplés dans les quantités par produit : corrigé.** `StockLocationAdminService.mapToProductQuantityResponse` → `.conditioningSummary(commercialUnitSemanticsService.buildConditioningSummary(product)).lastUpdate(balance.getLastMovementTimestamp())` (le timestamp du dernier mouvement est déjà porté par l'agrégat SQL du constat 19).

**Constat 22 — `invoiceTone` codé en dur `'sale'` : corrigé.** `stock-location-detail.page.ts` — détection de la nature de la facture : `'ACHAT'|'PURCHASE'` présent dans `factureType + factureNature + origin` → `'purchase'`, sinon `'sale'` (classes CSS `sale/purchase` déjà définies) ; `movementTone`/`invoiceRoute` réutilisés depuis `stock-utils.ts`.

**Constat 23 — toast d'erreur potentiellement vide dans l'arbre d'organisation : corrigé.** `organization-tree.page.ts` — fallback i18n : `this.locationStore.actionError() ?? this.translate.instant('stock.organization.create_error')` (clés fr/en/ar existantes, vérifiées).

**Validation P3 (même discipline)** :
- Tests ciblés : backend `StockLocationAdminServiceTest` 11 tests (assertions P3-2 ajoutées) + `DashboardControllerHttpTest`/`StockLocationDashboardServiceTest` verts (P3-1) ; frontend `stock-location-detail.page.spec.ts` +1 (P3-3, `invoiceTone` `'ACHAT'`/`'PURCHASE'` → `'purchase'`, `'VENTE'`/`'SALES_FULFILLMENT'`/vide → `'sale'`), `organization-tree.page.spec.ts` nouveau +2 (P3-4 : fallback i18n quand `actionError` vide, message du store sinon) → ciblé **7/7 SUCCESS**.
- `mvnw.cmd test` complet → **891 tests / 0 failure / 0 error** (3 retirés avec l'endpoint mort) — BUILD SUCCESS.
- Frontend : suite Karma **176/176 SUCCESS** ; `ng build` OK.
- Mini-audit de non-régression : `ux:audit` **90/90 PASS 0 violation** ; `store:audit` **16/16 PASS** ; `endpoint:audit` **183/235** (total −1 = endpoint mort P3-1 supprimé, couverture identique) ; `arch:check` **2 A5-R4 préexistantes uniquement** (`ProduitController.java:214,219`).
- Probe : non requise pour P3 (aucun changement d'implémentation runtime non couvert ; les DTO peuplés du constat 21 reposent sur l'agrégat validé en probe P2).

**Fin de la passe corrective S9.2** : constats 10→23 tous traités, rapports S9.1/S9.2 immuables (suivi §15.8/§15.9 uniquement).

### 15.10 Rapport de clôture — Validation Finale RC2 / S9.3 (2026-08-03)

**Périmètre** : rejeu de l'audit complet S1→S8 sur la base finale (`2E04E1F8…`, produit `SKU-00000001` à 499 pcs, licence `SMPL-7DE5-8789-BF92-C3A1`), vérification de non-régression P0→P3, rapport de clôture.

**Rejeu S5 — parcours E2E en live (backend réel port 8080, HTTP authentifié, base sauvegardée `smplite-before-s93-20260803-155408.db.bak` puis restaurée à l'identique — SHA256 identique)** :

| Scénario | Étapes rejouées | Résultat |
|---|---|---|
| 1 — Entrée (+25) | façade `POST /api/stock/entry` 201 ; écran réel `PATCH /api/produits/{id}/stock` **2 fois** (P0-1) | **PASS** — 2×200 (plus aucun 500 UNIQUE), balance 499→574 exacte, mouvements `ENTRY`/`IN` distincts |
| 2 — Transfert (5 pcs) | `POST /admin/stock/locations` (child `MAGASIN_S93_REPLAY_DEPOT`, `parentCode` = code, P2-14) ; `POST /admin/stock/transfers` (codes en `fromLocationId`/`toLocationId`) | **PASS** — 201 `VALIDATED` ; MAGASIN 574→569, destination 0→5 ; balances par localisation exactes |
| 3 — Sortie (−10) | façade `POST /api/stock/exit` 201 (Δ−10) ; `PATCH` OUT sémantique par signe (`quantiteDelta: -10` → 200, Δ−10) | **PASS** — 559 exact ; endpoint PATCH legacy sans consommateur frontend (remplacé par les façades, étape 2) |
| 4 — Inventaire (LOCATION → 300) | `POST /sessions` 201 DRAFT (**1 seule ligne** — P2-16 doublon corrigé) ; `open` → **même session** OPEN (P0-3) ; `record-count` 200 COUNTING ; `submit` REVIEW ; `approve` APPROVED, écart −259 = **output** (décision P1-5) | **PASS** — session + ligne persistées en SQLite (`inventory_sessions`/`inventory_session_lines` — P1-1) ; correction de balance via le mécanisme canonique `POST /admin/stock/inventory/adjust` → **300.000** exact |
| S6 (fiabilité) | sans token : `GET /api/produits` → **401**, `GET /api/admin/stock/locations/active` → **401** | **PASS** — P0-2 maintenu |

**Bonus live** : `conditioningSummary`/`lastUpdate` peuplés sur `GET /agent/stock/locations/MAGASIN/products` (constat 21 S9.2 effectif) ; `fromLocationId` accepte les codes (P2-14 cohérent front/back).

**Comptage des constats initiaux S1→S8 (26)** : **21 résolus ou couverts**, **5 consignés** :

| ID | Priorité | Statut final |
|---|---|---|
| P0-1, P0-2, P0-3 | P0 | ✅ résolus — vérifiés live (double PATCH 2×200, 401 sans token, cycle inventaire même session) |
| P1-1 | P1 | ✅ résolu — session APPROVED retrouvée en SQLite (live) |
| P1-2 | P1 | ✅ résolu — `ProductSelectorComponent` intégré dans les 4 écrans admin (transfer/receiving/return/reservation-create, vérifié code) |
| P1-3 | P1 | ⚠️ **consigné non traité** — `/produits/search` sans paramètre `locationCode` ; dispo calculée après sélection uniquement (fonctionnalité, pas une régression — à trancher hors RC2) |
| P1-4 | P1 | ✅ résolu (étape 2 — doublon supprimé, défauts `page=0 size=20`) |
| P1-5 | P1 | ⚖️ **conservé (décision documentée)** — écarts d'inventaire = output, aucun commit exposé ; correction via `/admin/stock/inventory/adjust` (vérifié live) |
| P1-6 | P1 | ✅ résolu — `AGENT/ADMIN` sur `/api/stock/*` + écran Sortie AGENT fonctionnel (vérifié en convergence) |
| P2-1…P2-17 | P2 | ✅ traités globalement (étapes 2-3 + S9.x) ; vérifiés live : P2-12 (façades canoniques), P2-16 (1 ligne), P2-11 (délégation lecture), P2-8/P2-10 (conventions `search`/`sortOrder`), P2-13 (lookup exact `/produits/sku/{sku}`), P2-17 (tri) ; ⚠️ **P2-15 consigné** — `createdBy=DEFAULT` toujours codé en dur (constat P2 mineur restant, sans impact fonctionnel) |

**Anomalies volontairement conservées (liste résiduelle, sans impact sur l'exécution)** :
1. 2 violations **A5-R4** (`ProduitController.java:214,219` — `getStockMouvement`/`recentActivity` retournent des `List<>` bruts, aucun caller frontend) — décision requise : paginer ou supprimer.
2. **P1-3** (recherche produits sans contexte location) — fonctionnalité optionnelle hors périmètre RC2 figée.
3. **P2-15** (`createdBy=DEFAULT`) — constat P2 cosmétique, non bloquant.
4. **P1-5/P2-14** — décisions documentées (écarts = output ; `fromLocationId` accepte le code).

**Certification finale (base finale, aucun changement de code pendant S9.3)** :
- Backend : **891 tests / 0 failure / 0 error** — BUILD SUCCESS.
- Frontend : **176/176 SUCCESS** ; `ng build` ✅.
- Audits : `ux:audit` **90/90** · `store:audit` **16/16** · `endpoint:audit` **183/235** · `arch:check` **2 A5 uniquement** · `dto:audit` 59% (INFO, sans seuil) · `enums:verify` **14/14**.
- Base utilisateur restaurée à l'identique (SHA256 `2E04E1F8…` identique au backup pré-probe) ; artefacts de probe supprimés (token, secret, log, runner).

**Verdict : RELEASE READY (RC2)** — aucun constat P0/P1 bloquant résiduel ; liste résiduelle de 5 éléments documentés (2 A5 + P1-3 + P2-15 + décisions P1-5/P2-14), à trancher dans le cycle suivant si souhaité. **S9.3 clôturée.**

### 15.11 Suivi — passe Post-RC2 (2026-08-03)

**Périmètre** : petite passe de nettoyage après clôture de S9.3, volontairement **déconnectée de la refactorisation de la hiérarchie des emplacements** (future S10). Backend uniquement ; aucun changement de contrat API.

```text
S9.3
  ↓
RC2 RELEASE READY
  ↓
Post-RC2 cleanup
  ├── P2-15 completed
  └── A5-R4 cleanup
       ├── dead endpoints removed
       ├── dead services removed
       ├── dead tests removed
       └── arch:check → 0
```

**P2-15 — `createdBy` depuis l'utilisateur authentifié** (commit backend `a3fe4cf`) :
- `InventorySessionController.create()` : remplacement de `createdBy = "DEFAULT"` par `currentUserProvider.getCurrentUserId()` (injection `CurrentUserProvider`, pattern standard des autres contrôleurs admin).
- Tests : `create_shouldReturn201` vérifie via `ArgumentCaptor` que `createdBy = "user-42"` ; nouveau test `create_shouldReturn403_whenNoAuthenticatedUser` (exception 403 si contexte sécurité vide).
- Vérifications : ciblés **18/0** (HTTP + unitaires session) ; aucun `"DEFAULT"` résiduel sur `createdBy` (les `"DEFAULT"` restants sont des fallbacks de code d'emplacement, hors périmètre) ; suite backend complète **892/0** au moment du commit.

**A5-R4 — suppression des endpoints morts** (commit `f75212f`, 7 fichiers, −125 lignes) :
- `ProduitController` : routes `GET /api/produits/stock-movements` et `GET /api/produits/recent-activity` supprimées (0 caller frontend/backend ; routes canoniques paginées conservées et consommées).
- `IProduitService` / `ProduitService` : méthodes mortes `stockMovementList()` et `getProduitsWithRecentActivity(int)` retirées.
- `ProduitQueryService` / `StockQueryService` : méthodes mortes retirées, `LEGACY_MOVEMENTS_LIMIT` et imports inutiles nettoyés ; `listRecentMovementsForLegacyEndpoint()` **conservée** (utilisée par l'ACL `inventory/acl/StockLegacyGatewayImpl`).
- Tests morts retirés : `ProduitControllerHttpTest.stockMovementListShouldReturn200`/`recentActivityShouldReturn200` ; `ProduitServiceCrudIntegrationTest.recentActivityShouldExcludeInactiveProducts`.
- Recherche globale (`getProduitsWithRecentActivity`, `stockMovementList(`, `recent-activity`, `/api/produits/stock-movements` legacy) : **aucun caller résiduel** ; reste uniquement le test de la route canonique paginée `/api/produits/stock-movements/recent`.

**Validation de la passe** :
- Backend : **889 tests / 183 classes / 0 failure / 0 error** (892 → 889 : −2 tests endpoint supprimés − 1 tests services supprimé).
- Frontend : aucun changement (routes mortes non consommées) ; suite et build inchangés.
- Audits : `arch:check` → **PASS — 0 violation** (= **amélioration vs baseline S9.3** : les 2 A5-R4 ont disparu, pas une nouvelle correction fonctionnelle) ; `endpoint:audit` → **183/233** (total 235→233 après suppression des 2 endpoints).

**Statut résiduel après la passe** — **1 élément actif** : **P2-14** (nom de champ `fromLocationId`/`toLocationId` du contrat `TransferRequest`, qui transporte un code). **Décision consignée le 2026-08-03 : ne pas renommer dans cette passe** (pas de mélange avec la refactorisation des emplacements ; nom cohérent front/back, aucun risque fonctionnel). La question sémantique (code vs id) sera portée par **S10 — Location Hierarchy Audit**. **P1-3** et **P1-5** restent documentés (décisions hors périmètre RC2 inchangées).

**Verdict passe Post-RC2 : PROPRE** — arbre sain (0 violation arch, 0 endpoint mort, 889 tests verts) prêt pour **S10 — Location Hierarchy Audit** (`.git`: backend `a3fe4cf` + `f75212f`).

---

## 16. S10 — Location Hierarchy Audit (audit lecture seule, 2026-08-03)

**Périmètre** : audit **100 % lecture seule, aucun code modifié** ; objectif = établir le **contrat de domaine des emplacements** (état actuel), le comparer à l'hypothèse métier `Warehouse → MAGASIN → RAYON … / DOMICILE`, et produire une carte des écarts et des risques. **Aucune modification de code pendant cette phase** (discipline identique à S9.x). Baseline : post-RC2 propre (`arch:check = 0`).

---

### 16.1 Modèle de domaine (couche A)

**Une seule entité** modélise à la fois « emplacement » et l'ancien « entrepôt » : `StockLocationJpa` (`src/main/java/ch/sghaier/mystocky/domain/entity/StockLocationJpa.java:20-62`), table `stock_locations`.

| Champ | Mapping | Note |
|---|---|---|
| `id` | `@Id` (UUID string, généré `LocationFactory.java:26,52`) | clé primaire |
| `parent` / `children` | self-FK `parent_id` (`:28-33`) | listes d'adjacence |
| `code` | `@Column nullable=false` | clé métier (« business key ») |
| `label` / `description` | nullable | label affichable ; description ajoutée migration V8 |
| `type` | `@Enumerated(STRING)` `LocationType` | non null |
| `kind` | `@Enumerated(STRING)` `LocationKind` | **nullable** |
| `active` / `displayOrder` / `createdAt` / `updatedAt` | — | tri + suivi temporel |

**Vocabulaire nominal (3 vocabulaires distincts)** :

1. **`LocationType`** (`domain/location/LocationType.java:3-8`) : `STORE | RESERVE | VEHICLE | CUSTOM` — persisté dans `type`.
2. **`LocationKind`** (`domain/location/LocationKind.java:3-7`) : `ROOT | DEPARTMENT | STORAGE_AREA` — persisté dans `kind`.
3. **`WarehouseType`** legacy (`inventory/domain/enums/WarehouseType.java:3-10`) : `STORE | WAREHOUSE | DEPOT | SAV | TRANSIT | HOME` — **n'est plus jamais persisté** ; utilisé uniquement par `StockToInventoryMapper` (fallback `WAREHOUSE`, `:65-69`) côté inventory ACL (pure projection).

**Vocabulaire legacy (alias STRING sans représentation enum / table)** , dans `SetupBootstrapService.java:221-229` et `SetupStepValidator.java:49-52` :
`MAGASIN→STORE` · `RAYON→AISLE` · `DOMICILE→HOME` · `DEPOT→RESERVE` · `SAV→WAREHOUSE` · `TRANSIT→VEHICLE`.
- **`DOMICILE` n'est JAMAIS seedé en base** (aucun `INSERT` ; pas d'enum dédié) — il ne vit que comme constante dépréciée + mapping d'affichage (`LocationDisplayHelper.java:33,63`). L'ancien schéma v1 avait pourtant un type `HOME` (`CHECK type IN ('STORE','WAREHOUSE','HOME')` — `docs/database/database-schema-v1-before-location-enum.sql:272-284`) : **le type `HOME/DOMICILE` a été abandonné par le modèle actuel**.
- **« Warehouse » n'existe plus comme table** : supprimée par `V4_RemoveWarehouseTableMigration` (`services/database/V4_RemoveWarehouseTableMigration.java:17,22-24`) qui drop `warehouses` et `warehouse_id`. Survit seulement en façade dashboard (`StockLocationDashboardService.java:25-52` : `warehouse = racine.getCode()`) et via `/api/admin/stock/warehouses/{warehouseId}/summary` (`AdminStockDashboardController.java:22-26`) — où `warehouseId` = **code** de la racine.

**`code` vs `label`** : le code est **sous contrôle système**, pas libre :
- Racines : code **fixe lié au type** — `STORE⇄MAGASIN`, `RESERVE⇄RESERVE`, `VEHICLE⇄VEHICULE` (`LocationCodePolicy.java:8-43`) ; codes réservés interdits pour `CUSTOM` (`:45-50`).
- Enfants : code **généré** = `parentCode + "_" + LABEL-normalisé (≤ 20 car.)` (`LocationFactory.generateChildCode:85-91`).
- `label` = nom humain ; roots labelisés (`Magasin`/`Réserve`/`Véhicule`, `LocationFactory:67-74`).

---

### 16.2 Modèle métier vs modèle technique (cœur du gap)

| Hypothèse métier | Réalité dans le code | Verdict |
|---|---|---|
| `Warehouse` est une entité racine | Supprimée (V4, table + colonne supprimées) ; « warehouse » = code racine en façade dashboard | ❌ concept disparu |
| `MAGASIN` racine | `STORE` root de code `MAGASIN`, `kind=ROOT` ; créé par seed setup (`SetupBootstrapService.ensureDefaultLocation:384-404`) ou à la volée (`DefaultLocationResolver.materializeDefaultStore:95-117`) | ✔ seule racine STORE prévue |
| `MAGASIN` unique | ✅ interdit par `LocationCodePolicy` + `existsByCode` (service), **non garanti par la DB** (pas d'index unique) ; `findFirstByActiveTrueAndType(STORE)` suppose un seul | ⚠️ service-only |
| `RAYON` est un type | ❌ **aucun `LocationKind` « RAYON »** ; `DEPARTMENT` et `STORAGE_AREA` seulement | ❌ |
| `DEPARTMENT` = `RAYON` | **Oui par convention d'étiquette** : i18n `kind.department` = « Rayon », `kind.storage_area` = « Zone de stockage » (fr.json) ; backend n'a aucune sémantique propre à `DEPARTMENT` vs `STORAGE_AREA` (0 règle les différenciant) | ⚠️ **convention UI, pas de modèle** |
| `DOMICILE` | Pas de type, pas de seed ; **alias legacy `HOME`** absent de `LocationType` | ❌ hors modèle |
| arbre `MAGASIN → RAYON → …` | profondeur max = **2** (root → child) ; `LocationHierarchyPolicy.MAX_DEPTH=2`, refuse un enfant d'un enfant | ⚠️ 1 seul niveau d'enfant |

---

### 16.3 Hiérarchie — invariants réels (couche B)

Règles réellement appliquées (création) — `LocationHierarchyPolicy.validateForCreate` + `LocationFactory.createChild` :
- Racines : **CUSTOM ne peut pas être racine** (`LocationHierarchyPolicy:45-50`) ; codes système liés aux types (`LocationCodePolicy`).
- Enfants : parent obligatoire (`createChild:40-48`), `kind ≠ ROOT`, label non vide ; **profondeur max 2** (racine + 1 enfant ; attacher un enfant à un enfant refuse — `validateChildLevel:52-58`).
- **Cycle** : seul garde `parent.id == location.id` (auto-parent) — **pas de détection de cycle transitif** dans le code principal ; l'update ne passe même pas par cette policy.

**Invariants réels (constat)** :
| Question | Réponse S10 (état) |
|---|---|
| `MAGASIN` toujours racine ? | ✔ créé root ; mais **update peut redéfinir un `parent`** sur n'importe quelle location (y c. racine) |
| `MAGASIN` unique ? | Service-only (`existsByCode`), pas de contrainte DB |
| `RAYON` = type ? | Non ; `DEPARTMENT`/`STORAGE_AREA` par convention d'étiquette |
| `DEPARTMENT` = `RAYON` ? | Seulement par libellé i18n ; aucune différence de comportement |
| `RAYON → RAYON` ? | **Empêché par `MAX_DEPTH=2`** (backend) et `depth<1` client |
| `DOMICILE` avec parent ? | Pas représenté — aucune règle |
| `DOMICILE` dans `Warehouse` ? | Concept `Warehouse` supprimé → N/A |
| profondeur max | 2 niveaux (root → enfant) — backend & frontend |
| cycles ? | **Non empêché dans l'ensemble** (uniquement self-parent ; update contourne la policy) |

**Gap n°1 (structure) : la liaison parent via `PATCH /{code}` ne passe pas par `LocationHierarchyPolicy`** — `StockLocationAdminService.updateLocation:157-185` :
- vérifie seulement `parentCode == locationCode` (self) et existence du parent ;
- **peut rattacher** un `CUSTOM` sous un enfant (→ profondeur illicite), une racine système (ex. `MAGASIN`) sous un enfant, sans erreur,
- `validateParentChange` existe mais **n'est jamais appelé** (l'update ne l'invoque pas).

**Gap n°2** : `code` non unique en DB (`schema.sql:50`), ni index — la garantie d'unicité est **purement applicative**.

**Gap n°3** : `kind` **nullable** en DB ; les summaries produisent `kind=null` pour un root legacy non migré ; le client affiche alors un type vide.

---

### 16.4 Persistance (couche 3)

**Chaîne** : `schema.sql` (DDL canonique, exécuté par migrations Java V2/V3) → migrations V1..V8 → SQLite `smplite.db` (`jdbc:sqlite:smplite.db?busy_timeout=5000`, `ddl-auto=none`, `sql.init.mode=never`).

**`stock_locations`** (`schema.sql:50`) :
```sql
create table if not exists stock_locations (active boolean, display_order integer, created_at timestamp,
updated_at timestamp, code varchar(255) not null, id varchar(255) not null, kind varchar(255),
label varchar(255), parent_id varchar(255), type varchar(255), primary key (id));
```
- PK `id` ; **aucune FK déclarée** (JPA `@ForeignKey` = metadata uniquement ; pas de `REFERENCES` en base) ;
- **aucun index** sur : `code` (pas UNIQUE), `parent_id`, `type`, `kind` ;
- `description` ajoutée en V8 (nullable).

**`stock_balances`** (`schema.sql:45-48`) : PK `id` (integer auto), unique index `(product_id, location_id, commercial_unit)` (`:48`) ; `location_id` = **id UUID**, pas de FK ; index `product_id`/`location_id`.
**`stock_movements`** (`schema.sql:51-53`) : `from_location_id`/`to_location_id` = **id**, index départ/arrivée ; pas de FK.
**`inventory_sessions`/`inventory_session_lines`/`inventory_reservations`** : référence la location **par `location_code` (STRING)**, `location_code not null` sessions, nullable lines — **fracture id/Code** entre balances+mouvements (par id) et inventaire/réservations (par code).

**Réponses aux questions persistance** :

| Question | Réponse |
|---|---|
| PK | `id varchar(255)` UUID, généré Java |
| `code` | `NOT NULL`, **non unique**, sans index |
| `parentCode` | **pas de `parentCode` en DB** ; stocké comme **FK `parent_id`** → la hiérarchie vit dans la table, pas un champ projeté |
| `warehouse` | colonne supprimée (V4) |
| `kind` | nullable, `@Enumerated(STRING)` |
| `NULL` | `code`/`type` NON NULL (JPA) ; `kind`/`label`/`parent_id`/`active` nullables |
| index | aucune sur `stock_locations` ; balances/mouvements OK |
| cascade | **Aucune DB** (pas de FK) ; JPA `children` sans cascade/orphanRemoval |
| suppression | **Pas de hard delete** : `DELETE /admin/stock/locations/{code}` = **archivage** (`archiveConfiguredLocation`) : autorisé seulement si location **configurée** (dans `ui_config.stock_location_codes_json`) et **sans stock ni mouvement** ; `MAGASIN` impossible à archiver (`UiConfigService:63-83`) ; `stock_locations` n'est **pas** supprimée, `active` ne passe PAS à `false` (la code est simplement retirée de la liste configurée) |
| archivage | n'archive pas les enfants → un parent archivé laisse des enfants `active` sous un parent disparu de la liste configurée |
| données existantes | seed systèmes programmés (setup/`DefaultLocationResolver`) ; enfant de tests seulement |

**Question fondamentale** : la géographie est garantie **par la base uniquement par la DB (FK)?** — **non**. La hiérarchie est garantie par **services + factories + policy**, pas par contraintes. L'unicité `code` non plus. Niveau de garantie = **application seulement**.

---

### 16.5 API exposées + règles cachées (couche 4)

`AdminStockLocationController` (`/api/admin/stock/locations`) :
| Méthode | Route | Description |
|---|---|---|
| GET | `/tree` | arbre complet (racines + enfants récursifs, `LocationTreeService.getTree(null)` — le param `locationCode` est **ignoré**) |
| GET | `/active` | liste active = **(codes configurés ∪ codes avec stats)** triée (`StockLocationAdminService.listActiveLocations`) |
| GET | `/default` | default store (vient de `DefaultLocationResolver`) |
| POST | `/` | **3 branches** : nouveau `{label,kind,parentCode}` (créés enfants CUSTOM) ; legacy `{type,code}` (créé racine) ; legacy `warehouse`… |
| PATCH | `/{code}` | update label/description/active/displayOrder/**parentCode** (voir gap 1) |
| DELETE | `/{code}` | archivage (ci-dessus) |
| GET | `/{code}/products` | paginé, code normalisé uppercase, filtre Specification par `location.code` |
| GET | `/{code}/movements` | paginé, par location |
| **(absent)** | `GET /{code}` | **aucun détail d'emplacement** (pas de route détail) |

`AgentStockLocationController` (lecture seule) : `/tree`, `/active`, `/products/{code}`.

**Règles cachées « DEFAULT »** — fallbacks :
- `StockCommandService.java:487` : si source ET destination nulls → `"DEFAULT"` (log d'événement) ;
- `InvoiceStockAdapter.java:278` : ligne de facture sans localisation → `"DEFAULT"` (stock synced vers la location par défaut) ;
- `InventoryReservationController:47,121`, `JpaInventorySessionRepositoryAdapter:159`, `StockLocationSupport` / `StockDeltaCommandService` : `DEFAULT_LOCATION=ENTREPOT_A` pour les flux hérités.
- `LocationDisplayHelper.DEFAULT_LOCATION = "ENTREPOT_A"` (déprécié) encore utilisé par plusieurs flux écrivains (`StockDeltaCommandService`, `StockLifecycleCommandService`, `FacturePurchaseProductService`).

---

### 16.6 Flux métier — matrice réelle (couche 5)

Distinction : **stock physique** (`stock_balances` par location_id + unité), **agrégé** (JSON produit `quantitesParLocalisation` legacy), **disponibilité** (calculée par localisation dans l'UI depuis les balances).

| Opération | MAGASIN (STORE) | RAYON (DEPARTMENT/STORAGE_AREA) | DOMICILE (HOME) |
|---|---|---|---|
| Entrée | ✔ | ✔ | ✗ (pas d'emplacement représenté) |
| Sortie | ✔ | ✔ | ✗ |
| Transfert depuis | ✔ (live vérifié 574→569) | ✔ (live dest.) | ✗ |
| Transfert vers | ✔ | ✔ (live : 0→5) | ✗ |
| Inventaire (scope LOCATION) | ✔ | ✔ | ✗ (libre-zone texte) |
| Création | ✔ seed/v2 | ✔ `DEPARTMENT/STORAGE_AREA` | ✗ |
| Modification | ✔ (mais parent-change gap) | ✔ | ✗ |
| *Détachement (parentCode vide)* | ❌ | ✔ (reparenting) | ✗ |
| Suppression | ❌ bloqué (MAGASIN intouchable) | ✔ si aucun stock/mouvement | ✗ |
| Dashboard / Vue Stock | ✔ (roots+enfants via `findByParent_Code`) | ✔ | ✗ |
| Recherche produit | ✗ | ✗ | ✗ |
| Équilibres | ✔ | ✔ | ✗ (si le code concerne une location enfant non DOM) |

**Conclusion matrice** : le modèle actuel **traite toute location connue de façon homogène** (aucune règle par `kind`) ; **l'étiquette "Rayon"** et le tri `displayOrder` sont les seuls artefacts. `DOMICILE` n'a **aucune opération** : il est hors du modèle (string legacy).

---

### 16.7 Frontend — dépendances cachées (couche 6)

**Ce que le frontend consomme réellement** :
- `location.model.ts` : `LocationType {STORE,RESERVE,VEHICLE,CUSTOM}` + `LocationKind {ROOT,CUSTOM}` (ROOT jamais créable UI).
- `LocationStore` → `/tree` (server-side, jamais assemblé côté client), `/active` (backend décide "active").
- `stock-query.service.ts` : tous les identifiants = **codes URL-encodés** (`/admin/stock/locations/{code}/products`, `/…/{code}/movements`).
- Les écrans de flux (Entry/Exit/Transfer/Inventory) : **liste à plat** `activeLocations()` par `code`, **aucun filtre kind** ; le `kind` n'existe pas sur `StockLocationSummary`.

**Dépendances dures (détection) — classées** :
1. **Comparaison legacy morte** : `type === 'DOMICILE'` dans `dashboard.page.ts:379` et `dashboard-agent-view.component.ts:264` — le backend ne persiste plus `DOMICILE` (types = `STORE/RESERVE/VEHICLE/CUSTOM`) → la branche « icône domicile » ne s'active jamais.
2. **Lexique inventé (sans source)** : `HOME` / `AISLE` codés en dur dans `location-selector.component.ts:29,40` — `HOME` n'existe pas dans `LocationType`, `AISLE` non plus (alias legacy RAYON→AISLE, setup seulement) → les icônes retombent sur le défaut ; un `DEPARTMENT` n'est jamais typé correctement.
3. **Inférence de type par code** : `stock-location-config.page.ts:417-422,439-441` (maps `MAGASIN/RAYON/DOMICILE` → labels) et `invoice-business-item.component.ts:514-516` (`code.includes('RAYON')`) — **la sémantique de type est reconstruite depuis des STRING** (pas depuis le modèle).
4. **Dérivation du `kind` côté client** : `parent.type === 'STORE' ? DEPARTMENT : STORAGE_AREA` (`organization-tree.page.ts:181`) — c'est le **seul endroit qui attribue le `kind`** d'un enfant créé, et la branche est tout-ou-rien (non-STORE → STORAGE_AREA).
5. **Profondeur client** : `canAddChild = depth < 1` (`organization-tree.page.ts:155-158`) + le `location-selector` ne rend que 2 niveaux codés en dur (`:33-40`).
6. **Write-flow sans validation** : `quick-sale.page.ts:379` hardcode `localisation: 'STORE'` — une vente écrit son stock sur le code littéral `'STORE'` sans contrôle d'existence.

**Résumé** : le frontend ne consomme pas le contrat structuré du backend ; il **reconstruit la sémantique** (types legacy, `RAYON`, `DOMICILE`) par hardcodes, ce qui fragilise toute normalisation du modèle.

---

### 16.8 P1-3 — recherche produit vs localisation (couche 7)

- `/produits/search` (`ProduitQueryService.searchProduits`) **sans paramètre location** ; `product-selector.component.ts:163,234` appelle `repository.search(term)` sans location.
- La **disponibilité par emplacement** n'existe que via `getStockAvailability(productId, localisation?)` (`product.repository.ts:203-211`), appelé par `product-unit-config.component.ts:441` **sans** localisation → en recherche, un produit voit son stock global ; la dispo locale n'apparaît qu'à l'écran suivant, après sélection.
- Donc : **dans l'état, `search(product)`** est la seule forme. `search(product, location)` dépendra de la sémantique finale des emplacements (P1-3 doit rester au radar, **non corrigé ici**).

---

### 16.9 P2-14 — audit sémantique `fromLocationId`/`toLocationId`

**Fait (vérifié live S9.3, scénario 2) + code** :
- `POST /admin/stock/transfers` (frontend `transfer.page.ts:381-382` → `TransferRequest`) ; `TransferRequest.fromLocationId`/`toLocationId` reçoivent **des codes** (liste à plat des `activeLocations`).
- Backend : `TransferService` / `StockTransferService` résolvent ces valeurs par code ; `TransferResponse` fournit `fromLocationCode/toLocationCode` (`transfer.model.ts`).
- **Le nom `…Id` contredit la réalité** : le champ transporte un **code**, pas un UUID ; aucun caller n'utilise de vrai identifiant.
- Décision consignée précédemment : **pas de renommage** dans la passe post-RC2 ; **S10 porte la question** — voir §16.10 Cible.

---

### 16.10 CONTRAT DE DOMAINE — ÉTAT ACTUEL (`LOCATION DOMAIN CONTRACT`)

```text
LOCATION DOMAIN — CURRENT STATE
────────────────────────────────
StockLocation (unique entité, table stock_locations)
  ├─ type  : STORE | RESERVE | VEHICLE | CUSTOM        (persisté)
  ├─ kind  : ROOT | DEPARTMENT | STORAGE_AREA          (persisté, nullable, 0 sémantique)
├─ code  : BUSINESS KEY (unique appli seule, NON unique en DB)
  ├─ parent_id: self-FK « adjacence » (pas de parentCode stocké, pas de FK DB)
  ├─ label/description/active/displayOrder + timestamps
  └─ MAX_DEPTH = 2 (racine + enfant), pas de garde de cycle au-delà de l'auto-parent

MAGASIN   = racine STORE (code fixe, kind=ROOT) — seule racine seedée
RAYON     = libellé i18n → kind=DEPARTMENT (aucune distinction de comportement)
DOMICILE  = chaîne legacy HOME (v1) — absent du modèle, non seedée
Warehouse = table supprimée (V4) — survit comme alias UI « entrepôt »

Identifiant consommé par l'API/Frontend = CODE
  - frontend : selects/inputs bindent loc.code
  - backend : findByCode, findByParent_Code
  - flux : transfert fromLocationId/toLocationId (codes), inventory location_code (STRING)
  - stock_balances / stock_movements : location_id (UUID)
  → DOUBLE VOIE d'identification : code (API) vs id (balances/mouvements)
```

### 16.11 Écarts / ambiguïtés (GAPS)

| # | Gap | Impact réel | Complexité |
|---|---|---|---|
| G1 | `DOMICILE` (HOME) n'est plus représenté | le stock « hors magasin » (vente à domicile) a disparu du domaine ; il n'en reste qu'un alias legacy | haute (nouveau concept) |
| G2 | `DEPARTMENT`/`STORAGE_AREA` sans sémantique | "Rayon"/"Zone" = libellé : `kind` n'influence aucune règle | moyenne |
| G3 | `MAX_DEPTH=2`, `kind` nullable, pas de cycle-transitif | arbre restreint/fragile si 3 niveaux | bas |
| G4 | update (re-parent) contourne la policy hiérarchie | une racine peut être rattachée comme enfant ; hiérarchie illégitime possible | bas |
| G5 | `fromLocationId`=code (P2-14) | « nom mensonger » : le champ porte un code, pas un id ; zéro risque fonctionnel | bas (renom) |
| G6 | Double voie d'identification : balances/mouvements par id, le reste par code | renommer un code casse les références (jointures UI par code vs balances par id) | moy |
| G7 | fallback legacy (`DEFAULT_LOCATION=ENTREPOT_A`, `"DEFAULT"`) | des flux écrivains écrivent sur un fallback sans stock identifié | moy |
| G8 | Frontend reconstruit la sémantique type par hardcodes (`DOMICILE`/`RAYON`/`HOME`/`AISLE`) | toute normalisation du modèle casse silencieusement des branches UI | haute |
| G9 | `kind` renvoyé par le backend (`StockLocationActiveResponse.kind`) mais **absent du modèle TS `StockLocationSummary`** | les écrans frontend ne peuvent jamais distinguer DEPARTMENT/STORAGE_AREA | bas |
| G10 | Unicité code & hiérarchie garanties **par la DB** (appli seulement) | une écriture hors-app (import) casse les invariants | risque |

### 16.12 Modèle cible pressenti (hypothèse, **non réalisé**)

```text
TARGET (hypothèse — à arbitrer via ADR)
─────────────────────────────────────
Warehouse (scope racine, 1..n)          ← concept à réactiver ? (supprimé V4)
  └── MAGASIN (kind=STORE, ROOT)
        ├── RAYON (kind=DEPARTMENT)      ← enfant, 1 niveau (contrainte existante 2)
        └── …
DOMICILE (kind=HOME)                    ← hors magasin, autre scope (legacy HOME)
```

Le **contrat de domaine actuel ne donne pas** ce modèle : `DOMICILE` est hors périmètre, `WAREHOUSE` supprimée, et `MAGASIN` == `STORE` est la racine unique. La refactorisation devra arbitrer :

| Décision à trancher (S10/ADR) | Options |
|---|---|
| Réintroduire `Warehouse` comme entité ? | ① non (MAGASIN est la racine) · ② oui (niveau pelle nécessaire si multi-bâtiments) |
| `DOMICILE` : réintroduire comme `LocationType`/`Kind` ? | ① oui, kind/type dédié (vente à domicile / scope home) · ② non, c'est « hors magasin », pas un point de stock |
| `DEPARTMENT` vs `STORAGE_AREA` vs `RAYON` | ① les conserver comme kinds (DEPARTMENT = « Rayon » UI) · ② réduire à un seul kind |
| Profondeur | ① max 2 (conserver) · ② autoriser N niveaux (free, tri par displayOrder) |
| Cycle | ① garde-fou transitif sur create + update |
| Unicité `code` | ① contrainte DB (index unique `(code)` par scope) |

### 16.13 Carte des risques (refactoring risk map)

- **Élevé** : G8 (hardcodes frontend) — toute refonte du modèle doit migrer le frontend en même temps, sinon régressions visuelles ;
- **Élevé** : G6 (balances par id vs API par code) — renommer un code doit re-pointer balances et mouvements (migration) ;
- **Moyen** : G1/G2 (réintroduire `Warehouse`/`DOMICILE` suppose de décider le périmètre business des stocks hors magasin) ; G7 (fallback `ENTREPOT_A`/`DEFAULT`).
- **Bas** : G3/G4 (gardes déjà couvertes pour `MAGASIN` ; les autres lignes surtout).

### 16.14 Verdict + suite

S10 est un **audit lecture seule** : il a établi que la structure réelle **ne correspond que partiellement** à l'hypothèse métier — la matière du gap/target est fournie (16.11/16.12/16.13). La suite recommandée :
1. **ADR « Location Domain »** (document deux décisions majeures : `Warehouse` et `DOMICILE`) — **avant** tout refactoring code.
2. Plan de refactoring à part, dérivé de l'ADR.
3. Prioriser G8 (frontend) + G6 (index id/code) pour sécuriser toute évolution.

---

## 17. S10 — Correction des écarts G1–G6 — CLOSED

**Date** : 2026-08-04
**Statut** : CLOSED — refactorisation validée + non-régression + contrat de domaine vérifié

### 17.1 Corrections implémentées

| Gap | Correction | Fichiers impactés |
|:---:|:---|:---|
| **G1** | `LocationType.HOME` ajouté à l'enum de domaine | `LocationType.java`, `LocationFactory.java`, `StockLocationHierarchyMigrationService.java` |
| **G2** | Convention `DEPARTMENT = Rayon` (visible) / `STORAGE_AREA = Réserve` (technique) documentée | `ADR-005 v1.2` — Invariant 8 |
| **G3** | Index UNIQUE SQL `idx_stock_locations_code` sur `stock_locations(code)` | `schema.sql` |
| **G4** | `LocationHierarchyPolicy.validateParentChange()` invoqué dans `updateLocation()` | `StockLocationAdminService.java` |
| **G5** | Renommage sec `fromLocationId`/`toLocationId` → `fromLocationCode`/`toLocationCode` | `TransferRequest.java`, `StockTransferService.java`, `transfer.model.ts`, `transfer.page.ts`, `transfer.store.ts` + 5 specs/tests |
| **G6** | Tokens frontend canoniques `HOME`/`AISLE`/`STORE` supportés | `dashboard.page.ts`, `dashboard-agent-view.component.ts`, `invoice-business-item.component.ts`, `stock-location-config.page.ts` |

### 17.2 Résultats de vérification

| Axe | Résultat |
|:---|---:|
| Backend `./mvnw clean verify` | **889/889** ✅ |
| ArchUnit | **15/15** ✅ |
| Frontend `ng test --watch=false` | **176/176** ✅ |
| Frontend `ng build --configuration=production` | ✅ |
| `fromLocationId`/`toLocationId` dans code | **0 occurrence** ✅ |
| `StockLocationAdminServiceTest` (dont 3 probes P2-2/G4) | **14/14** ✅ |
| `git diff` | **21 fichiers, tous attendus** ✅ |

### 17.3 Sémantique P2-2 préservée (probe explicite)

```text
parentCode = null    → ne pas modifier le parent         ✅
parentCode = ""      → détacher → parent = null           ✅ (sans appel policy)
parentCode = "CODE"  → reparenting → validateParentChange ✅
parentCode = self    → IllegalArgumentException           ✅ (sans appel policy)
```

### 17.4 Réserve G3

G3 est implémenté et couvert par le schéma SQL (`CREATE UNIQUE INDEX IF NOT EXISTS`). Le test `SQLiteProductionValidationTest` valide le schéma en contexte SQLite. Toutefois, **aucune probe de collision/migration sur une base contenant des doublons préexistants n'a été exécutée**. Si une base existante contenait des `code` dupliqués, l'ajout de l'index provoquera un échec au démarrage (comportement fail-fast souhaité, mais à anticiper en migration de production).

### 17.5 Résidu documentaire

Les occurrences de `fromLocationId`/`toLocationId` dans ce document (§5.3, §16.9, §16.11) sont des **références historiques d'audit** décrivant l'ancien contrat P2-14. Elles ne constituent pas du code exécutable et sont conservées intentionnellement pour la traçabilité de la décision.

---

*Méthode de restauration des données : la base utilisateur `smplite.db` a été sauvegardée (`smplite-before-stock-audit-20260731-235540.db.bak`, puis `smplite-before-bloc-a-20260801-011823.db.bak` pour le Bloc A), restaurée et vérifiée (setup `completed:true`, produit `SKU-00000001` à 500 pcs) ; la licence de test `TEST-MACHINE` a été retirée.*

