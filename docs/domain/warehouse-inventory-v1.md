# Warehouse & Inventory Domain Specification v1.1

**Status :** SIGNÉE
**Date :** Juillet 2026
**Produit :** SMP Lite
**Cible :** Épicerie, boutique, boucherie, boulangerie, petit commerce

---

## 1. Modèle métier

### 1.1 Topologie

```
Company (1)
    └── Warehouse système (1, technique)
            ├── STORE (ROOT)
            │    └── DEPARTMENT (child, depth=1)
            │         ex: "Rayon Boissons", "Rayon Frais"
            ├── RESERVE (ROOT)
            │    └── STORAGE_AREA (child, depth=1)
            │         ex: "Stock arrière"
            └── VEHICLE (ROOT, optionnel)
```

### 1.2 Contraintes structurelles

- 1 Company = 1 Warehouse = plusieurs StockLocations
- Hiérarchie : depth <= 2 (root + 1 niveau enfant)
- Pas de hiérarchie profonde (Zone→Allée→Rayon→Bac→Palette → SMP Pro)

### 1.3 Typage fort — LocationType & LocationKind

Le modèle utilise deux énumérations distinctes pour éviter la confusion entre rôle métier et structure physique.

#### LocationType — Rôle de stockage

```java
public enum LocationType {
    STORE,    // Surface de vente
    RESERVE,  // Stock arrière
    VEHICLE,  // Stock mobile (livraison)
    CUSTOM    // Autre (usage libre)
}
```

Supprimés de SMP Lite : `AISLE`, `SHELF`, `HOME`, `WAREHOUSE` (réservés SMP Pro).

#### LocationKind — Nature structurelle

```java
public enum LocationKind {
    ROOT,          // Niveau racine (parent == null)
    DEPARTMENT,    // Rayon enfant d'un STORE
    STORAGE_AREA   // Zone enfant d'une RESERVE
}
```

Correspondance :

| LocationType | LocationKind autorisé |
|-------------|----------------------|
| STORE       | ROOT uniquement      |
| RESERVE     | ROOT uniquement      |
| VEHICLE     | ROOT uniquement      |
| CUSTOM      | ROOT ou DEPARTMENT ou STORAGE_AREA |

### 1.4 Codes système

| Type | Code interne (systemCode) | Label défaut (FR) | Obligatoire |
|------|--------------------------|-------------------|-------------|
| STORE | `STORE_MAIN` | Magasin principal | Oui |
| RESERVE | `RESERVE_MAIN` | Réserve | Oui |
| VEHICLE | `VEHICLE_01` | Véhicule | Non |

Les labels sont i18n : ils varient par langue sans impact sur la logique métier.

### 1.5 Cycles de vie

#### Warehouse

```
CREATED (par Setup)
    │
    v
ACTIVE (toujours)
```

- Un seul état : ACTIVE
- Pas de création utilisateur
- Pas de suppression

#### StockLocation

```
DRAFT ───> ACTIVE ───> ARCHIVED
              │
              v
          (stock possible)
```

- DRAFT : créé mais pas encore actif
- ACTIVE : opérationnel, peut contenir du stock
- ARCHIVED : plus utilisable, stock vidé

---

## 2. Agrégats DDD

### 2.1 Warehouse Aggregate

```
WarehouseJpa
├── id: String (UUID)
├── code: "DEFAULT"
├── name: "Entrepôt principal"
├── active: true (toujours)
├── defaultLocation: StockLocationJpa
└── locations: List<StockLocationJpa>
```

Invariants :
- `count(warehouse) == 1` par company
- `active == true` (immuable)
- `code == "DEFAULT"` (système)
- R18 : `exists(location.type == STORE)` toujours vrai

### 2.2 StockLocation Aggregate

```
StockLocationJpa
├── id: String (UUID)
├── systemCode: String (unique, interne)
├── label: String (i18n, affichage utilisateur)
├── type: LocationType (STORE|RESERVE|VEHICLE|CUSTOM)
├── kind: LocationKind (ROOT|DEPARTMENT|STORAGE_AREA)
├── active: boolean
├── warehouse: WarehouseJpa
├── parent: StockLocationJpa (nullable)
├── children: List<StockLocationJpa>
└── displayOrder: int
```

Invariants :
- `type == STORE` ⟹ `kind == ROOT`
- `type == RESERVE` ⟹ `kind == ROOT`
- `type == VEHICLE` ⟹ `kind == ROOT`
- Le type est un `LocationType` enum, jamais une chaîne libre
- `parent == null` ⟹ `kind == ROOT` (depth=0)
- `parent != null` ⟹ `kind != ROOT` (depth=1 max)
- `parent != null` ⟹ même warehouse
- `active == false` ⟹ `stockCount == 0`

### 2.3 StockBalance (Inventory Aggregate)

```
StockBalanceJpa
├── id: String (UUID)
├── product: ProductJpa
├── location: StockLocationJpa
├── currentQuantity: Double
├── reservedQuantity: Double
└── lastMovementTimestamp: LocalDateTime
```

Invariants :
- `currentQuantity >= 0`
- `reservedQuantity >= 0`
- `reservedQuantity <= currentQuantity`
- `(product, location)` unique

### 2.4 Transfer Aggregate

```
StockMovementJpa
├── id: String (UUID)
├── product: ProductJpa
├── fromLocation: StockLocationJpa
├── toLocation: StockLocationJpa
├── quantity: Double
├── type: MovementType
├── status: MovementStatus
└── timestamp: LocalDateTime
```

### 2.5 InventorySession Aggregate

À définir (Phase 2) — gestion des inventaires physiques et écarts.

---

## 3. Bounded Contexts

| Context | Responsabilité | Aggregate Root | Porte d'entrée |
|---------|---------------|----------------|----------------|
| **Warehouse** | Gestion warehouse système | `Warehouse` | `SystemWarehouseResolver` |
| **Inventory** | Stock, balances, mouvements | `StockBalance` | `StockBalanceService` |
| **Transfer** | Déplacement inter-location | `StockMovement` | `TransferService` (hexagonal) |
| **Sales** | Vente, décrémentation stock | `Facture` | `SalesStockLocationResolver` |
| **Purchasing** | Achats, réapprovisionnement | `PurchaseOrder` | `FacturePurchaseProductService` |

Communication entre contexts :
- Inventory ⟶ LocationReference (abstraction, pas JPA direct)
- Sales ⟶ Inventory (via commandes)
- Purchasing ⟶ Inventory (via commandes)

---

## 4. Règles métier

### 4.1 Règles d'existence

| # | Règle | Source |
|---|-------|--------|
| R1 | 1 Warehouse par Company | `SystemWarehouseResolver` |
| R2 | Codes système : MAGASIN, RESERVE, VEHICULE | `LocationCodePolicy` |
| R3 | Pas de création implicite de Location | Toute création via `LocationFactory` |
| R17 | Typage fort : le type est un `LocationType` enum, pas une chaîne | `LocationCodePolicy` |
| R18 | Warehouse possède obligatoirement un STORE | `LocationCodePolicy` |

### 4.2 Règles de validation

| # | Règle | Déclencheur |
|---|-------|-------------|
| R4 | depth(location) <= 2 | Création / modification parent |
| R5 | type=STORE ⟹ kind=ROOT | Création |
| R6 | type=RESERVE ⟹ kind=ROOT | Création |
| R7 | type=VEHICLE ⟹ kind=ROOT | Création |
| R8 | Pas de cycle dans hiérarchie | Création / modification parent |
| R9 | code unique par Company | Création |
| R10 | stock_json interdit (lecture seule après migration) | Écriture produit |

### 4.3 Règles de cohérence

| # | Règle |
|---|-------|
| R11 | Stock total = somme des StockBalance par location |
| R12 | Stock réservé <= stock courant |
| R13 | Location archivée ⟹ stockCount == 0 |
| R14 | Chaque STORE racine doit avoir au moins un DEPARTMENT après setup | Invariant post-setup |
| R15 | Un DEPARTMENT ne peut exister sans parent STORE | Création |
| R16 | Location archivée : stockBalance=0 et aucun enfant actif | Archivage |

---

## 5. Permissions

| Action | ADMIN | AGENT |
|--------|-------|-------|
| Consulter warehouse | ✅ | ✅ |
| Consulter locations | ✅ | ✅ |
| Créer location | ✅ | ❌ (via config) |
| Modifier location | ✅ | ❌ |
| Archiver location | ✅ | ❌ |
| Voir stock | ✅ | ✅ |
| Transférer stock | ✅ | ✅ |
| Faire inventaire | ✅ | ✅ |
| Créer produit | ✅ | ✅ |
| Modifier produit | ✅ | ❌ |

---

## 6. Événements

| Événement | Publisher | Consumer |
|-----------|-----------|----------|
| `LocationCreatedEvent` | StockLocationAdminService | AuditService, NotificationService |
| `LocationUpdatedEvent` | StockLocationAdminService | AuditService, NotificationService |
| `LocationArchivedEvent` | StockLocationAdminService | AuditService, NotificationService |
| `StockMovedEvent` | TransferService | NotificationService |
| `StockThresholdReachedEvent` | StockBalanceService | NotificationService |

Note : Le cache n'est jamais un consommateur métier d'événements. `DefaultLocationResolver` (supprimé en P1) ne devait pas réagir aux événements domaine.

---

## 7. Plan de migration P0 → P4

### Phase P0 — Stabilisation du modèle

Objectif : éliminer les contradictions immédiates.

| # | Tâche | Fichiers |
|---|-------|----------|
| P0.1 | Désactiver Warehouse CRUD | `AdminWarehouseController.java` → lecture seule |
| P0.2 | SystemWarehouseResolver | Nouveau : `services/system/SystemWarehouseResolver.java` |
| P0.3 | Supprimer StockLocationCatalog | `utilities/StockLocationCatalog.java` → supprimer |
| P0.4 | LocationCodePolicy | Nouveau : `services/stock/LocationCodePolicy.java` |
| P0.5 | LocationHierarchyPolicy | Nouveau (max depth=2) |
| P0.6 | Uniq constraint warehouse.company | `WarehouseJpa.java` |
| P0.7 | Corriger type="MAGASIN" → "STORE" | `WarehouseService.java` |

### Phase P1 — Unification création emplacement

| # | Tâche | Fichiers |
|---|-------|----------|
| P1.1 | LocationFactory (unique entry point) | Nouveau |
| P1.2 | Supprimer auto-create DefaultLocationResolver | `DefaultLocationResolver.java` |
| P1.3 | Supprimer auto-create StockBalanceService | `StockBalanceService.java` |
| P1.4 | Appliquer LocationCodePolicy partout | Tous les callers |

### Phase P2 — Stock authority

| # | Tâche | Fichiers |
|---|-------|----------|
| P2.1 | Supprimer stock_json de ProductJpa | `ProductJpa.java` |
| P2.2 | Supprimer ProductJsonParser | Si plus utilisé |
| P2.3 | Supprimer StockJsonReconciliationSweep | Scheduler |
| P2.4 | Migrer données stock_json → stock_balances | Script SQL |

### Phase P3 — Nettoyage architecture

| # | Tâche | Fichiers |
|---|-------|----------|
| P3.1 | Supprimer StockTransferService legacy | `services/stock/StockTransferService.java` |
| P3.2 | Garder TransferService hexagonal | `transfer/internal/TransferService.java` |
| P3.3 | Découper StockLocationAdminService (600l, 13 injections) | Services spécialisés |

### Phase P4 — Tests domaine

| # | Tâche | Invariants couverts |
|---|-------|---------------------|
| P4.1 | WarehouseDomainTest | R1, R3 |
| P4.2 | LocationHierarchyTest | R4, R8 |
| P4.3 | LocationCodePolicyTest | R5, R6, R7 |
| P4.4 | StockInvariantTest | R11, R12, R13 |
| P4.5 | TransferDomainTest | Règles transfert |
| P4.6 | InventorySessionTest | Règles inventaire |

---

## 8. Legacy Isolation Strategy

### 8.1 Principe

Le nouveau domaine ne dépend jamais du legacy. Le legacy est adapté par des adapters.

```
Old ProductService
        │
        v
InventoryAdapter (anti-corruption layer)
        │
        v
StockBalanceUseCase (hexagonal)
```

### 8.2 Règles

- Le code hexagonal (`inventory/`, `transfer/`) n'importe jamais de classes JPA legacy directement
- `StockLocationJpa`, `WarehouseJpa`, `StockBalanceJpa` sont considérés legacy jusqu'à migration complète
- Les nouveaux use cases reçoivent des interfaces (ports) ; les implémentations JPA sont des adapters
- La suppression de `stock_json` et la migration vers `stock_balances` se fait via un script de comparaison avant suppression de colonne

### 8.3 Isolation concrète

| Composant legacy | Adapter | Port hexagonal |
|-----------------|---------|----------------|
| `StockBalanceJpa` | `StockBalanceAdapter` | `StockBalanceRepository` |
| `StockLocationJpa` | `LocationAdapter` | `LocationRepository` |
| `WarehouseJpa` | `WarehouseAdapter` | `WarehouseRepository` |

---

## 9. Annexes

### 9.1 Références

- ADR-007 : `docs/architecture/ADR/ADR-007-warehouse-inventory-model.md`
- Audit modèle : `docs/architecture/SMP_LITE_DOMAIN_MODEL.md`
- Audit UX frontend : `MyStocky\docs\audit\STOCK_UX_AUDIT.md`
- Audit navigation : `MyStocky\docs\audit\NAVIGATION_ACTION_MATRIX.md`

### 9.2 Décisions bloquantes

| Décision | Valeur | Date |
|----------|--------|------|
| Q1 — Mono-entrepôt | ✅ Oui | Juillet 2026 |
| Q2 — Hiérarchie max 2 niveaux | ✅ Oui | Juillet 2026 |
| Q3 — StockLocationCatalog | ❌ Supprimé | Juillet 2026 |
| Q4 — Warehouse CRUD | ❌ Lecture seule | Juillet 2026 |
| Q5 — Stock source of truth | ✅ stock_balances | Juillet 2026 |
| Q6 — Création implicite | ❌ Interdite | Juillet 2026 |
| Q7 — Typage fort (enum vs string) | ✅ LocationType enum obligatoire | Juillet 2026 |
| Q8 — LocationKind | ✅ ROOT / DEPARTMENT / STORAGE_AREA | Juillet 2026 |
