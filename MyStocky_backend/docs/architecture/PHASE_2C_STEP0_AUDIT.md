# Phase 2C — Step 0 : Execution Flow Audit

## Summary

| Métrique | Valeur |
|----------|--------|
| Controllers analysés | 47 |
| Endpoints identifiés | **215** |
| Services analysés | ~95 |
| Repositories JPA | 48 |
| Repositories hexagonaux (non-JPA) | 7 |
| God Classes ( >400 lignes) | **7** |
| Violations CQS critiques | **0** |
| Violations repository direct controller | **2** (read-only) |
| God Classes candidates | **7** |

---

## Intent Distribution

| Intention | Endpoints | % |
|-----------|-----------|---|
| **PROJECTION** (GET — listes, recherches, dashboards) | 139 | **64.7%** |
| **MUTATION** (POST / PUT / PATCH / DELETE) | 84 | **39.1%** |
| &nbsp;&nbsp; POST | 43 | |
| &nbsp;&nbsp; PUT | 12 | |
| &nbsp;&nbsp; PATCH | 15 | |
| &nbsp;&nbsp; DELETE | 14 | |
| **EXPORT** (PDF, CSV, rapports) | 4 | **1.9%** |
| **ADMIN** (configuration, maintenance) | ~30 | inclus dans PROJECTION/MUTATION |
| **LOOKUP** (détail par ID) | ~25 | inclus dans PROJECTION |
| **SYSTEM** (health, monitoring) | ~5 | inclus dans PROJECTION |

---

## CQS Violations

### Violation A — Controller → Repository direct (lecture)

**Trouvé : 2 controllers avec injection directe de repository (lecture seule)**

#### 🔸 AuthController
- Fichier : `controllers/AuthController.java`
- Repository : `JpaUserRepository`
- Appels : `findByUsername()`, `findByEmail()`
- Usage : lookup utilisateur pour login
- **Priorité : MEDIUM** — devrait passer par `AdminUserService`

#### 🔸 AdminSeedController
- Fichier : `controllers/admin/AdminSeedController.java`
- Repositories : `JpaCategoryRepository`, `JpaProductRepository`
- Appels : `count()`
- Usage : status de seeding
- **Priorité : LOW** — read-only, statut technique

### Violation B — Query qui modifie l'état

**Aucune détectée.** Tous les GET sont read-only.

### Violation C — Command qui retourne une projection complexe

**Trouvé : plusieurs endpoints mutation retournent des DTO riches.**

Exemples :
- `POST /api/produits` → retourne `ProduitResponse` complet (projection complexe)
- `PATCH /api/produits/{prod_id}/stock` → retourne `ProduitResponse`
- `POST /api/factures` → retourne `FactureResponse` complet

**Priorité : BASSE** — pattern standard REST (retourner l'objet créé). Acceptable tant que la mutation est atomique.

---

## God Classes Identifiées

### 1. DashboardService
- **Lignes :** ~2800
- **Dépendances :** ~25
- **Responsabilités :** KPIs financiers, analytics produits, insights clients, stock health, tendances, patterns saisonniers
- **Mixe C/Q :** OUI
- **Recommandation :** DÉCOUPER — extraire `DashboardFinancialService`, `DashboardStockHealthService`, `DashboardChartsService` en services autonomes (partiellement déjà fait).

### 2. InvoiceQueryService
- **Lignes :** ~1000+
- **Dépendances :** ~12
- **Responsabilités :** Recherche/filtrage/pagination factures, chargement avec lignes/paiements/retours, agrégation ventes journalières
- **Mixe C/Q :** NON (read-only)
- **Recommandation :** DÉCOUPER — séparer les agrégations des recherches.

### 3. StockCommandService
- **Lignes :** ~800+
- **Dépendances :** ~15
- **Responsabilités :** Init, ajuster (IN/OUT/TRANSFER), décrémenter, delta batch, impact stock depuis factures, mouvements
- **Mixe C/Q :** OUI (commands)
- **Recommandation :** Extraire `StockImpactHandler`, `StockDeltaProcessor`.

### 4. DailyFactService
- **Lignes :** ~652
- **Dépendances :** ~17
- **Responsabilités :** Construire les faits quotidiens (financiers, stock, produits, agents, clients) depuis factures, mouvements, sessions
- **Mixe C/Q :** OUI
- **Recommandation :** DÉCOUPER par domaine (FinancialFactBuilder, StockFactBuilder, SalesFactBuilder...).

### 5. StockLocationAdminService
- **Lignes :** ~641
- **Dépendances :** ~7
- **Responsabilités :** Lire/écrire locations, quantités produits, mouvements paginés, stock-QC par location
- **Mixe C/Q :** NON (query-heavy mais a aussi des writes)
- **Recommandation :** Extraire les projections (`StockLocationQueryService`) des mutations (`StockLocationCommandService`).

### 6. ProduitService
- **Lignes :** ~600+
- **Dépendances :** ~15
- **Responsabilités :** CRUD produit, hiérarchie unités, stock JSON, pricing, images, sync fournisseur, parsing JSON, migration
- **Mixe C/Q :** OUI
- **Recommandation :** Extraire `ProduitCommandService`, `ProduitQueryService`, `ProduitValidator`, `ProduitMigrationHandler`.

### 7. StockConsistencyChecker
- **Lignes :** ~550
- **Dépendances :** ~6
- **Responsabilités :** Détection dérive balance-vs-movement, détection doublons, scoring intégrité, estimation dry-run rebuild
- **Mixe C/Q :** NON (read-only)
- **Recommandation :** Maintenir mais réduire par extraction des algorithmes de scoring.

---

## Flux Architecturaux par Domaine

### Domaine Produit
```
ProduitController (19 endpoints)
    │
    ├── GET, POST, PUT, DELETE → IProduitService / ProduitService
    │                                  │
    │                                  ├── JpaProductRepository
    │                                  ├── JpaStockBalanceRepository
    │                                  ├── JpaCategoryRepository
    │                                  ├── UnitHierarchyEngine
    │                                  ├── StockUnitConverter
    │                                  └── ProductJsonParser
    │
    ├── PATCH /stock → adjustStock() → StockCommandService → StockWriteService → JpaStockMovementRepository
    │
    └── GET /stock-availability → UnitHierarchyEngine → StockUnitConverter → JpaStockBalanceRepository
```

### Domaine Facture
```
FactureController (20 endpoints)
    │
    ├── Commandes → FactureService → InvoiceCommandService → JpaInvoiceRepository
    │                                                   ├── InvoicePaymentService → JpaPaymentLedgerRepository
    │                                                   ├── InvoiceReturnService → JpaInvoiceReturnRepository
    │                                                   └── StockImpactCalculator → StockCommandService
    │
    └── Requêtes → InvoiceQueryService → JpaInvoiceRepository
```

### Domaine Stock / Mouvements
```
StockCommandService (800+ lignes)
    ├── StockWriteService → JpaStockMovementRepository + StockBalanceService
    ├── StockBalanceService → JpaStockBalanceRepository
    ├── StockQueryService → JpaStockMovementRepository + JpaStockBalanceRepository
    └── StockReconciliationService → StockConsistencyChecker
```

### Domaine Dashboard
```
DashboardController (9 endpoints)
    │
    ├── IDashboardService / DashboardService (~2800 lignes)
    │       ├── DashboardFinancialService
    │       ├── DashboardChartsService
    │       ├── DashboardComplianceService
    │       ├── DashboardStockHealthService
    │       └── → multiples repositories JPA
    │
    └── DashboardOptimizationSettingsController → DashboardOptimizationSettingsService
```

---

## Plan de Migration Recommandé

### Step 1 — Controller cleanup (priorité basse, effort faible)
- [ ] `AuthController` : déléguer `findByUsername()`/`findByEmail()` à `AdminUserService`
- [ ] `AdminSeedController` : utiliser un service de seed status

### Step 2 — Découpage des God Classes (priorité haute, effort moyen)
- [ ] `DashboardService` (2800L) → services spécialisés (partiellement fait)
- [ ] `ProduitService` (600L) → `ProduitCommandService` + `ProduitQueryService`
- [ ] `StockCommandService` (800L) → extraire handlers spécialisés

### Step 3 — CQS formel (priorité moyenne, effort moyen)
- [ ] Ajouter un guard test `@EnforceCQS` qui vérifie :
  - Aucun `@GetMapping` n'appelle `repository.save()`
  - Aucun `@PostMapping`/`@PutMapping`/`@DeleteMapping`/`@PatchMapping` n'est read-only
- [ ] Tagguer tous les endpoints avec `@Intent(MUTATION)` / `@Intent(PROJECTION)` / `@Intent(EXPORT)` etc.

### Step 4 — Fin des wrappers normalizeUnit (priorité basse, effort faible)
- [ ] Inliner les 3 wrappers null→"" restants (ProduitService, StockLocationAdminService, UnitHierarchyEngine)

---

## Métriques de Fermeture Phase 2C

| Critère | Objectif |
|---------|----------|
| Controllers avec repo direct | 0 → 0 |
| God Classes > 400 lignes | 7 → ≤ 4 |
| Wrappers normalizeUnit | 3 → 0 |
| Endpoints taggés @Intent | 0 → 215 |
| Guard CQS actif | NON → OUI |
| Tests | 0 régression |
| Documentation | Changelog Phase 2C |
| Git | tag `phase-2c-closed` |

---

*Audit généré le 2026-07-07 — Phase 2C Step 0*
