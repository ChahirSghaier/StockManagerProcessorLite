# Legacy Retirement Register

> Document d'architecture permanent — référence unique pour le décommissionnement des chemins legacy.
> Établi à l'issue du H2.1, après migration fonctionnelle 100 % des 19 pages de mutation.

---

## 1. Terminologie

| État    | Signification                                                |
| ------- | ------------------------------------------------------------ |
| KEEP    | Architecture permanente — projection, export ou lookup       |
| KERNEL  | Remplacé par Intent — encore appelé en mode HYBRID           |
| RETIRE  | Suppression immédiate après `kernelOnly` — plus de consommateur |
| DEAD    | Déjà supprimable — 0 consommateur identifié                  |

---

## 2. Plan de bascule (H3.x)

### H3.1 — HYBRID (today)

```
kernel.mode = HYBRID
```

Tous les chemins fonctionnent. Intents + legacy HTTP coexistent. Aucun changement fonctionnel.

### H3.2 — SHADOW (validation)

```
kernel.mode = SHADOW
```

Le legacy HTTP n'est plus appelé par le frontend. Le kernel compare les résultats :
```
Intent → Projection → compare() → legacy result
```
En cas de divergence : `AUDIT`. Sinon : `OK`.
Cette étape valide que le kernel produit des résultats identiques au legacy.

### H3.3 — KERNEL_ONLY (bascule)

```
kernel.mode = KERNEL_ONLY
```

Mode global unique (pas de per-endpoint toggle). Les mutations REST ne sont plus utilisées par le frontend. Les Intents deviennent l'unique point d'entrée. Les endpoints marqués `RETIRE` dans le registre peuvent être supprimés.

### H3.4 — Delete (nettoyage)

Suppression réelle du code legacy :
- Méthodes de mutation dans les repositories frontend
- Endpoints POST/PUT/PATCH/DELETE dans les controllers backend
- Controllers DEAD entiers
- Services et repositories morts

---

## 3. Registre — Frontend Repositories

### 3.1 ProductRepository

| Méthode           | HTTP  | Type       | État   | Remplacé par              |
| ----------------- | ----- | ---------- | ------ | ------------------------- |
| `create`          | POST  | MUTATION   | KERNEL | `ProductIntentFactory`    |
| `update`          | PATCH | MUTATION   | KERNEL | `ProductIntentFactory`    |
| `archive`         | DEL   | MUTATION   | KERNEL | `ProductIntentFactory`    |
| `list`            | GET   | PROJECTION | KEEP   | —                         |
| `getById`         | GET   | LOOKUP     | KEEP   | —                         |
| `search`          | GET   | PROJECTION | KEEP   | —                         |
| `getVariants`     | GET   | LOOKUP     | KEEP   | —                         |
| `getCategories`   | GET   | LOOKUP     | KEEP   | —                         |
| `getPricingHistory`| GET  | LOOKUP     | KEEP   | —                         |
| `getCausalGraph`  | GET   | LOOKUP     | KEEP   | —                         |

### 3.2 CategoryRepository

| Méthode   | HTTP  | Type       | État   | Remplacé par                |
| --------- | ----- | ---------- | ------ | --------------------------- |
| `create`  | POST  | MUTATION   | KERNEL | `CategoryIntentFactory`     |
| `update`  | PATCH | MUTATION   | KERNEL | `CategoryIntentFactory`     |
| `delete`  | DEL   | MUTATION   | KERNEL | `CategoryIntentFactory`     |
| `list`    | GET   | PROJECTION | KEEP   | —                           |
| `getById` | GET   | LOOKUP     | KEEP   | —                           |

### 3.3 InvoiceRepository

| Méthode           | HTTP  | Type       | État   | Remplacé par                |
| ----------------- | ----- | ---------- | ------ | --------------------------- |
| `create`          | POST  | MUTATION   | KERNEL | `InvoiceIntentFactory`      |
| `cancel`          | PATCH | MUTATION   | KERNEL | `InvoiceIntentFactory`      |
| `pay`             | POST  | MUTATION   | KERNEL | `InvoiceIntentFactory`      |
| `returnInvoice`   | POST  | MUTATION   | KERNEL | `InvoiceIntentFactory`      |
| `cancelReturn`    | POST  | MUTATION   | KERNEL | `InvoiceIntentFactory`      |
| `draft`           | POST  | MUTATION   | KERNEL | `InvoiceIntentFactory`      |
| `draft` (update)  | PUT   | MUTATION   | KERNEL | `InvoiceIntentFactory`      |
| `exportReceipt`   | GET   | EXPORT     | KEEP   | —                           |
| `get`             | GET   | LOOKUP     | KEEP   | —                           |
| `list`            | GET   | PROJECTION | KEEP   | —                           |

### 3.4 StockRepository

| Méthode               | HTTP  | Type       | État   | Remplacé par              |
| --------------------- | ----- | ---------- | ------ | ------------------------- |
| `createLocation`      | POST  | MUTATION   | KERNEL | `StockIntentFactory`      |
| `updateLocation`      | PATCH | MUTATION   | KERNEL | `StockIntentFactory`      |
| `archiveLocation`     | DEL   | MUTATION   | KERNEL | `StockIntentFactory`      |
| `adjustProductStock`  | PATCH | MUTATION   | KERNEL | `StockIntentFactory`      |
| `getDefaultLocation`  | GET   | LOOKUP     | KEEP   | —                         |
| `listActiveLocations` | GET   | PROJECTION | KEEP   | —                         |
| `listLocationProducts`| GET   | PROJECTION | KEEP   | —                         |
| `listLocationMovements`| GET  | PROJECTION | KEEP   | —                         |
| `listRecentMovements` | GET   | PROJECTION | KEEP   | —                         |
| `listProductMovements`| GET   | PROJECTION | KEEP   | —                         |

### 3.5 Balance / Dashboard / KPI

| Repository           | Toutes méthodes | Type       | État |
| -------------------- | --------------- | ---------- | ---- |
| `StockBalanceRepository` | `getSummary`, `findByProductId`, `getRotation`, etc. (11 GET) | PROJECTION | KEEP |
| `StockInfoRepository` | `getKpis`, `getProducts` (2 GET) | PROJECTION | KEEP |
| `DashboardRepository` | `getDashboard`, `getActivities`, `getTopSelling`, etc. (5 GET) | PROJECTION | KEEP |

### 3.6 UserRepository

| Méthode       | HTTP  | Type       | État   | Remplacé par                |
| ------------- | ----- | ---------- | ------ | --------------------------- |
| `create`      | POST  | MUTATION   | KERNEL | `AdminUserIntentFactory`    |
| `update`      | PATCH | MUTATION   | KERNEL | `AdminUserIntentFactory`    |
| `updateStatus`| PATCH | MUTATION   | KERNEL | `AdminUserIntentFactory`    |
| `list`        | GET   | PROJECTION | KEEP   | —                           |
| `getById`     | GET   | LOOKUP     | KEEP   | —                           |

### 3.7 PromotionRepository

| Méthode | HTTP  | Type       | État   | Remplacé par                |
| ------- | ----- | ---------- | ------ | --------------------------- |
| `create`| POST  | MUTATION   | KERNEL | `PromotionIntentFactory`    |
| `update`| PATCH | MUTATION   | KERNEL | `PromotionIntentFactory`    |
| `delete`| DEL   | MUTATION   | KERNEL | `PromotionIntentFactory`    |
| `list`  | GET   | PROJECTION | KEEP   | —                           |

### 3.8 CustomerRepository

| Méthode | HTTP  | Type       | État   | Remplacé par                |
| ------- | ----- | ---------- | ------ | --------------------------- |
| `create`| POST  | MUTATION   | KERNEL | `CustomerIntentFactory`     |
| `update`| PATCH | MUTATION   | KERNEL | `CustomerIntentFactory`     |
| `delete`| DEL   | MUTATION   | KERNEL | `CustomerIntentFactory`     |
| `list`  | GET   | PROJECTION | KEEP   | —                           |
| `search`| GET   | LOOKUP     | KEEP   | —                           |

### 3.9 ServiceConfigRepository

| Méthode | HTTP | Type       | État   | Remplacé par                  |
| ------- | ---- | ---------- | ------ | ----------------------------- |
| `save`  | PUT  | MUTATION   | KERNEL | `ServiceConfigIntentFactory`  |
| `get`   | GET  | LOOKUP     | KEEP   | —                             |

### 3.10 SetupRepository

| Méthode       | HTTP  | Type       | État   | Remplacé par              | Notes              |
| ------------- | ----- | ---------- | ------ | ------------------------- | ------------------ |
| `stepCompany` | POST  | MUTATION   | RETIRE | `SetupIntentFactory`      | Après SYSTEM_IMMUTABLE_BOUND |
| `stepAdmin`   | POST  | MUTATION   | RETIRE | `SetupIntentFactory`      | Après SYSTEM_IMMUTABLE_BOUND |
| `stepLocation`| POST  | MUTATION   | RETIRE | `SetupIntentFactory`      | Après SYSTEM_IMMUTABLE_BOUND |
| `stepLicense` | POST  | MUTATION   | RETIRE | `SetupIntentFactory`      | Après SYSTEM_IMMUTABLE_BOUND |
| `stepBusiness`| POST  | MUTATION   | RETIRE | `SetupIntentFactory`      | Après SYSTEM_IMMUTABLE_BOUND |
| `stepOperations`| POST| MUTATION   | RETIRE | `SetupIntentFactory`      | Après SYSTEM_IMMUTABLE_BOUND |
| `stepPrinter` | POST  | MUTATION   | RETIRE | `SetupIntentFactory`      | Après SYSTEM_IMMUTABLE_BOUND |
| `finalize`    | POST  | MUTATION   | RETIRE | `SetupIntentFactory`      | Après SYSTEM_IMMUTABLE_BOUND |
| `complete`    | POST  | MUTATION   | RETIRE | `SetupIntentFactory`      | Après SYSTEM_IMMUTABLE_BOUND |
| `status`      | GET   | LOOKUP     | KEEP   | —                         | —                  |
| `getCompany`  | GET   | LOOKUP     | KEEP   | —                         | —                  |
| `licenseStatus`| GET  | LOOKUP     | KEEP   | —                         | —                  |

### 3.11 IntentReadRepository

| Méthode | Type    | État | Notes       |
| ------- | ------- | ---- | ----------- |
| all 4   | LOOKUP  | DEAD | 0 consommateurs |

---

## 4. Registre — Backend Controllers

### 4.1 ProductController

| Endpoint                        | Verb   | Type       | État   |
| ------------------------------- | ------ | ---------- | ------ |
| `/admin/products`               | POST   | MUTATION   | KERNEL |
| `/admin/products/{id}`          | PATCH  | MUTATION   | KERNEL |
| `/admin/products/{id}/archive`  | DELETE | MUTATION   | KERNEL |
| `/admin/products`               | GET    | PROJECTION | KEEP   |
| `/admin/products/{id}`          | GET    | LOOKUP     | KEEP   |
| `/admin/products/search`        | GET    | PROJECTION | KEEP   |
| `/admin/products/price-history` | GET    | LOOKUP     | KEEP   |

### 4.2 CategoryController

| Endpoint                 | Verb   | Type       | État   |
| ------------------------ | ------ | ---------- | ------ |
| `/admin/categories`      | POST   | MUTATION   | KERNEL |
| `/admin/categories/{id}` | PATCH  | MUTATION   | KERNEL |
| `/admin/categories/{id}` | DELETE | MUTATION   | KERNEL |
| `/admin/categories`      | GET    | PROJECTION | KEEP   |
| `/admin/categories/{id}` | GET    | LOOKUP     | KEEP   |

### 4.3 InvoiceController

| Endpoint                           | Verb   | Type       | État   |
| ---------------------------------- | ------ | ---------- | ------ |
| `/admin/invoices/create`           | POST   | MUTATION   | KERNEL |
| `/admin/invoices/{id}/cancel`      | PATCH  | MUTATION   | KERNEL |
| `/admin/invoices/{id}/pay`         | POST   | MUTATION   | KERNEL |
| `/admin/invoices/{id}/return`      | POST   | MUTATION   | KERNEL |
| `/admin/invoices/{id}/return/cancel`| POST  | MUTATION   | KERNEL |
| `/admin/invoices/draft`            | POST   | MUTATION   | KERNEL |
| `/admin/invoices/draft/{id}`       | PUT    | MUTATION   | KERNEL |
| `/admin/invoices/{id}/receipt`     | GET    | EXPORT     | KEEP   |
| `/admin/invoices`                  | GET    | PROJECTION | KEEP   |
| `/admin/invoices/{id}`             | GET    | LOOKUP     | KEEP   |

### 4.4 StockController

| Endpoint                                         | Verb   | Type       | État   |
| ------------------------------------------------ | ------ | ---------- | ------ |
| `/admin/stock/locations`                         | POST   | MUTATION   | KERNEL |
| `/admin/stock/locations/{code}`                  | PATCH  | MUTATION   | KERNEL |
| `/admin/stock/locations/{code}`                  | DELETE | MUTATION   | KERNEL |
| `/produits/{id}/stock`                           | PATCH  | MUTATION   | KERNEL |
| `/admin/stock/locations`                         | GET    | PROJECTION | KEEP   |
| `/admin/stock/locations/active`                  | GET    | PROJECTION | KEEP   |
| `/admin/stock/locations/default`                 | GET    | LOOKUP     | KEEP   |
| `/admin/stock/locations/{code}/products`         | GET    | PROJECTION | KEEP   |
| `/admin/stock/locations/{code}/movements`        | GET    | PROJECTION | KEEP   |
| `/produits/stock-movements/recent`               | GET    | PROJECTION | KEEP   |
| `/produits/{id}/stock-movements`                 | GET    | PROJECTION | KEEP   |

### 4.5 StockBalance / Dashboard / KPI

| Controller           | Endpoints | Type       | État |
| -------------------- | --------- | ---------- | ---- |
| StockBalanceController | `/stock/balances/*`, `/dashboard/rotation-stock`, `/dashboard/dead-stock`, `/dashboard/abc-analysis`, `/dashboard/product-profitability`, `/dashboard/product-health`, `/dashboard/recommendations` (all GET) | PROJECTION | KEEP |
| StockKpiController   | `/dashboard/stock-kpis`, `/dashboard/stock-product-analytics` (GET) | PROJECTION | KEEP |
| DashboardController  | `/dashboard`, `/dashboard/activities`, `/dashboard/top-selling`, `/dashboard/stock-alerts`, `/dashboard/revenue-chart` (all GET) | PROJECTION | KEEP |

### 4.6 UserController

| Endpoint             | Verb   | Type       | État   |
| -------------------- | ------ | ---------- | ------ |
| `/admin/users`       | POST   | MUTATION   | KERNEL |
| `/admin/users/{id}`  | PATCH  | MUTATION   | KERNEL |
| `/admin/users/{id}/status` | PATCH | MUTATION | KERNEL |
| `/admin/users`       | GET    | PROJECTION | KEEP   |
| `/admin/users/{id}`  | GET    | LOOKUP     | KEEP   |

### 4.7 PromotionController

| Endpoint                | Verb   | Type       | État   |
| ----------------------- | ------ | ---------- | ------ |
| `/admin/promotions`     | POST   | MUTATION   | KERNEL |
| `/admin/promotions/{id}`| PATCH  | MUTATION   | KERNEL |
| `/admin/promotions/{id}`| DELETE | MUTATION   | KERNEL |
| `/admin/promotions`     | GET    | PROJECTION | KEEP   |

### 4.8 CustomerController

| Endpoint                 | Verb   | Type       | État   |
| ------------------------ | ------ | ---------- | ------ |
| `/admin/customers`       | POST   | MUTATION   | KERNEL |
| `/admin/customers/{id}`  | PATCH  | MUTATION   | KERNEL |
| `/admin/customers/{id}`  | DELETE | MUTATION   | KERNEL |
| `/admin/customers`       | GET    | PROJECTION | KEEP   |
| `/admin/customers/search`| GET    | LOOKUP     | KEEP   |

### 4.9 ServiceConfigController

| Endpoint             | Verb | Type       | État   |
| -------------------- | ---- | ---------- | ------ |
| `/admin/services`    | PUT  | MUTATION   | KERNEL |
| `/admin/services`    | GET  | LOOKUP     | KEEP   |

### 4.10 SetupController

| Endpoint                 | Verb   | Type       | État   |
| ------------------------ | ------ | ---------- | ------ |
| `/setup/step/company`    | POST   | MUTATION   | RETIRE |
| `/setup/step/admin`      | POST   | MUTATION   | RETIRE |
| `/setup/step/location`   | POST   | MUTATION   | RETIRE |
| `/setup/step/license`    | POST   | MUTATION   | RETIRE |
| `/setup/step/business`   | POST   | MUTATION   | RETIRE |
| `/setup/step/operations` | POST   | MUTATION   | RETIRE |
| `/setup/step/printer`    | POST   | MUTATION   | RETIRE |
| `/setup/finalize`        | POST   | MUTATION   | RETIRE |
| `/setup/complete`        | POST   | MUTATION   | RETIRE |
| `/setup/status`          | GET    | LOOKUP     | KEEP   |
| `/setup/company`         | GET    | LOOKUP     | KEEP   |
| `/setup/license-status`  | GET    | LOOKUP     | KEEP   |

### 4.11 Controllers DEAD (suppression totale)

| Controller                    | Endpoints                                            | État |
| ----------------------------- | ---------------------------------------------------- | ---- |
| `AdminPosCashRegisterController` | `/admin/pos/cash-registers/*`                      | DEAD |
| `AdminPosCashSessionController`  | `/admin/pos/cash-sessions/*`                       | DEAD |
| `AgentPosCashSessionController`  | `/agent/pos/cash-sessions/*`                       | DEAD |
| `PurchaseOrderController`        | `/purchase-orders/*`                               | DEAD |
| `SupplierController`             | `/suppliers/*`                                     | DEAD |
| `SalesOrderController`           | `/sales-orders/*`                                  | DEAD |
| `InventorySessionController`     | `/inventory/sessions/*`                            | DEAD |
| `InventoryWriteGraphController`  | `/inventory/write-graph/*`                         | DEAD |

---

## 5. Synthèse par état

| État   | Frontend repos | Backend endpoints | Actions |
| ------ | -------------- | ----------------- | ------- |
| **KEEP**   | 38 methods (GET)  | 38 endpoints (GET) | Aucune — architecture permanente |
| **KERNEL** | 25 methods (POST/PATCH/DEL) | 25 endpoints (POST/PATCH/DEL) | Remplacer par Intent après `kernelOnly` |
| **RETIRE** | 9 methods (Setup) | 9 endpoints (Setup) | Supprimer après `SYSTEM_IMMUTABLE_BOUND` |
| **DEAD**   | 4 methods (IntentReadRepository) | ~40 endpoints (8 controllers) | Supprimable immédiatement |

---

## 6. Ordre de décommissionnement

```
Priorité 1 : RETIRE — Setup (9 methods + 9 endpoints)
  → Après SYSTEM_IMMUTABLE_BOUND
  → Faible risque (plus appelé après bootstrap)

Priorité 2 : DEAD — IntentReadRepository (4 methods)
  → 0 consommateurs
  → Risque nul

Priorité 3 : DEAD — 8 controllers sans consommateurs (~40 endpoints)
  → 0 consommateurs frontend
  → Risque nul

Priorité 4 : KERNEL — Legacy CRUD produit/invoice/stock/users (25 methods + 25 endpoints)
  → Après activation de kernel.mode = KERNEL_ONLY
  → Validé par le mode SHADOW
```

---

## 7. Métriques de transition

| Métrique                              | H1     | H2.1   | Après H3.1 | Cible  |
| ------------------------------------- | ------ | ------ | ---------- | ------ |
| Pages mutation couvertes              | 19/19  | 19/19  | 19/19      | 19/19  |
| IntentFactories                       | 10     | 10     | 10         | 10     |
| Backend endpoints KEEP                | —      | 38     | 38         | 38     |
| Backend endpoints KERNEL              | 54     | 25     | 25         | 0      |
| Backend endpoints RETIRE              | 9      | 9      | **0**      | 0      |
| Backend endpoints DEAD                | 92     | ~40    | **0**      | 0      |
| Controllers DEAD supprimés            | 0      | 0      | **8**      | 8      |
| Setup mutation endpoints supprimés    | 0      | 0      | **9**      | 9      |
| Repositories mutation methods legacy  | 34     | 25     | **16**     | 0      |
| Legacy HTTP calls                     | 34     | 25     | **16**     | 0      |

---

---

## 8. Journal des suppressions

| Date | Élément | État | Issue |
|------|---------|------|-------|
| 2026-07-06 | `IntentReadRepository` (frontend) | DEAD → SUPPRIMÉ | 0 consommateurs |
| 2026-07-06 | `AdminPosCashRegisterController` | DEAD → SUPPRIMÉ | 0 consommateurs frontend |
| 2026-07-06 | `AdminPosCashSessionController` | DEAD → SUPPRIMÉ | 0 consommateurs frontend |
| 2026-07-06 | `AgentPosCashSessionController` | DEAD → SUPPRIMÉ | 0 consommateurs frontend |
| 2026-07-06 | `PurchaseOrderController` | DEAD → SUPPRIMÉ | 0 consommateurs frontend |
| 2026-07-06 | `SupplierController` | DEAD → SUPPRIMÉ | 0 consommateurs frontend |
| 2026-07-06 | `SalesOrderController` | DEAD → SUPPRIMÉ | 0 consommateurs frontend |
| 2026-07-06 | `InventorySessionController` | DEAD → SUPPRIMÉ | 0 consommateurs frontend |
| 2026-07-06 | `InventoryWriteGraphController` | DEAD → SUPPRIMÉ | 0 consommateurs frontend |
| 2026-07-06 | `IntentCoverageInvariantTest` (expected) | MIS À JOUR | 37 kinds, 8 business, 19 instrumentable |
| 2026-07-06 | `SetupController` POST endpoints (9 endpoints) | RETIRE → SUPPRIMÉ | GET `/status`, `/company`, `/license-status` conservés |
| 2026-07-06 | `SetupRepository` mutation methods (9 methods) | RETIRE → SUPPRIMÉ | `status()`, `getCompany()`, `licenseStatus()` conservés |
| 2026-07-06 | `SetupWizardPage` legacy HTTP calls | RETIRE → SUPPRIMÉ | Remplace par intents uniquement |
| 2026-07-06 | `InitialSetupService` | DEAD → SUPPRIMÉ | 0 consommateurs après suppression SetupController POST |
| 2026-07-06 | `OwnerSetupRequest`, `CompleteSetupRequest` (DTO) | DEAD → SUPPRIMÉ | Uniquement référencés par `InitialSetupService` |
| 2026-07-06 | 8 setup Request types dans `smp.types.ts` | DEAD → SUPPRIMÉ | Plus importés par aucun fichier |

---

*Dernière mise à jour : 2026-07-06*
*Registre validé par l'audit H2.1 — fait foi pour tout décommissionnement.*
