# Phase 1.6 — Inventaire des dépendances Warehouse

## Périmètre

Inventaire complet de toutes les références à `Warehouse`/`warehouse`/`entrepôt` dans le code source, le schéma de base de données, les tests, l'i18n et les modèles frontend.

**Prérequis** : Phase 1.5 terminée (ADR-005 + Architecture Guard + locationCode validé).

---

## Classification par sous-phase

### A1 — Persistance (entité JPA, repository, table, FK)

Suppression du stockage physique. Impact : **Moyen** — nécessite migration SQLite.

| # | Élément | Fichier | Impact |
|---|---------|---------|--------|
| 1.1 | Entité JPA `WarehouseJpa` | `domain/entity/WarehouseJpa.java` | Suppression directe |
| 1.2 | Repository JPA `JpaWarehouseRepository` | `domain/jparepo/JpaWarehouseRepository.java` | Suppression directe |
| 1.3 | Table `warehouses` | `resources/schema.sql:50` | Suppression + migration |
| 1.4 | FK `warehouse_id` dans `stock_locations` | `domain/entity/StockLocationJpa.java:28-30` + `schema.sql:51` | Remplacer par champ direct, supprimer FK |
| 1.5 | Index `idx_locations_warehouse` | `schema.sql:52` | Supprimer |
| 1.6 | Champ `warehouse_code` dans `inventory_sessions` | `domain/entity/InventorySessionJpa.java:27` + `schema.sql:18` | Supprimer (redondant avec `location_code`) |
| 1.7 | Champ `warehouse_code` dans `inventory_reservations` | `domain/entity/ReservationJpa.java` + `schema.sql:15` | Supprimer (redondant avec `location_code`) |
| 1.8 | Champ `warehouse_scope` dans `intent_log` | `domain/entity/IntentLogJpa.java` | Supprimer (redondant) |
| 1.9 | Méthode `findByWarehouse_Code()` | `domain/jparepo/JpaStockLocationRepository.java:26` | Supprimer (utiliser `findByCode`) |

**Risque** : Rupture de schéma pour bases existantes. Nécessite migration SQLite V4.

---

### A2 — Modèle de domaine (enums, domain models, paramètres)

Renommage des concepts. Impact : **Moyen** — changement de nom large mais mécanique.

| # | Élément | Fichier | Action |
|---|---------|---------|--------|
| 2.1 | Enum `WarehouseType` (inventory) | `inventory/domain/enums/WarehouseType.java` | Supprimer (déjà doublon de `LocationType`) |
| 2.2 | Domain model `Warehouse` (inventory) | `inventory/domain/model/Warehouse.java` | Supprimer (remplacé par `StockLocation`) |
| 2.3 | Param `WarehouseJpa warehouse` dans `LocationFactory` | `domain/location/LocationFactory.java:20,42` | Supprimer le paramètre |
| 2.4 | `StockItem.warehouseCode` | `inventory/domain/model/StockItem.java` | Renommer `locationCode` |
| 2.5 | `StockMovement.sourceWarehouseCode` / `destinationWarehouseCode` | `inventory/domain/model/StockMovement.java` | Renommer `sourceLocationCode` / `destinationLocationCode` |
| 2.6 | `StockKey.warehouseCode` | `inventory/domain/vo/StockKey.java` | Renommer `locationCode` |
| 2.7 | `StockDelta.warehouseCode` | `inventory/domain/vo/StockDelta.java` | Renommer `locationCode` |
| 2.8 | `StockItemProjection.warehouseCode` | `inventory/internal/StockItemProjection.java` | Renommer `locationCode` |
| 2.9 | Port `SystemWarehouseResolver` (inventory) | `inventory/domain/session/port/SystemWarehouseResolver.java` | Remplacer par `DefaultLocationResolver` ou supprimer |
| 2.10 | Impl `SimpleWarehouseResolver` | `inventory/internal/session/SimpleWarehouseResolver.java` | Supprimer |
| 2.11 | Legacy `SystemWarehouseResolver` | `services/system/SystemWarehouseResolver.java` | Supprimer (rôle repris par `DefaultLocationContextResolver`) |
| 2.12 | Events avec `warehouseCode` (6 fichiers) | `inventory/domain/session/events/*`, `inventory/event/*`, `transfer/domain/events/*` | Renommer champ `warehouseCode` → `locationCode` |
| 2.13 | `InventoryWriteGuard.recordWrite(String warehouseCode)` | `inventory/internal/InventoryWriteGuard.java` | Renommer paramètre |
| 2.14 | `StockMutationTraceGraph.warehouseCode` | `inventory/internal/StockMutationTraceGraph.java` | Renommer |
| 2.15 | `InventoryDriftReport.warehouseCode` | `inventory/internal/InventoryDriftReport.java` | Renommer |

**Risque** : Régression si des sérialisations JSON ou API exposent encore ces champs. Vérification croisée avec A4.

---

### A3 — Base de données (schéma canonique + migration)

Simplification physique. Impact : **Faible** — scripté.

| # | Action | Fichier |
|---|--------|---------|
| 3.1 | Créer migration V4 `DropWarehouseTable` | `services/database/V4_DropWarehouseTable.java` |
| 3.2 | `ALTER TABLE stock_locations DROP COLUMN warehouse_id` | V4 |
| 3.3 | `DROP INDEX idx_locations_warehouse` | V4 |
| 3.4 | `ALTER TABLE inventory_sessions DROP COLUMN warehouse_code` | V4 |
| 3.5 | `ALTER TABLE inventory_reservations DROP COLUMN warehouse_code` | V4 |
| 3.6 | `ALTER TABLE intent_log DROP COLUMN warehouse_scope` | V4 |
| 3.7 | `DROP TABLE warehouses` | V4 |
| 3.8 | Mettre à jour `schema.sql` (canonique) — retirer `warehouses` + `warehouse_id` | `resources/schema.sql` |
| 3.9 | Mettre à jour `LATEST_SCHEMA_VERSION` → 4 | `DatabaseVersionService.java` |

**Risque** : Aucun si précédé par A1-A2 (aucun code ne référence plus ces colonnes).

---

### A4 — Nettoyage final (DTO, controllers, frontend, i18n, tests)

Suppression des contrats publics et UI. Impact : **Élevé** — large périmètre, mais mécanique.

#### Backend — DTOs (suppression)

| # | Fichier | Action |
|---|---------|--------|
| 4.1 | `dto/admin/WarehouseRequest.java` | Supprimer |
| 4.2 | `dto/admin/WarehouseResponse.java` | Supprimer |
| 4.3 | `dto/stock/WarehouseSummaryResponse.java` | Supprimer |
| 4.4 | `dto/stock/WarehouseLocationLine.java` | Supprimer |
| 4.5 | `dto/stock/SalesStockContextResponse.java` | Supprimer (remplacé par réponse avec `locationCode` seulement) |
| 4.6 | `dto/produit/StockLocationCreateRequest.warehouseId` | Supprimer champ |

#### Backend — Controllers (suppression / nettoyage)

| # | Fichier | Action |
|---|---------|--------|
| 4.7 | `controllers/AdminWarehouseController.java` | Supprimer (déjà `@Hidden`) |
| 4.8 | `controllers/AdminStockDashboardController.java` — endpoint `/warehouses/{id}/summary` | Supprimer endpoint |
| 4.9 | `controllers/AdminStockLocationController.java` — param `warehouseId` | Supprimer paramètre |
| 4.10 | `controllers/InventorySessionController.java` — dépendance `SystemWarehouseResolver` | Remplacer par résolveur Location |

#### Backend — Services (suppression)

| # | Fichier | Action |
|---|---------|--------|
| 4.11 | `services/admin/WarehouseService.java` | Supprimer |
| 4.12 | `services/stock/SalesStockLocationResolver.java` | Supprimer (remplacé par `DefaultLocationContextResolver`) |
| 4.13 | `services/stock/StockLocationDashboardService.getWarehouseSummary()` | Supprimer méthode |
| 4.14 | `services/SetupBootstrapService.ensureDefaultWarehouse()` | Supprimer (créer MAGASIN directement via LocationFactory) |
| 4.15 | `services/SetupStepValidator` — constante `"WAREHOUSE"` | Nettoyer |
| 4.16 | `services/IntentLogService.warehouseScope` | Supprimer champ |
| 4.17 | `services/produit/StockLocationAdminService.createLocation()` — param `warehouseId` | Supprimer (utiliser location factory sans warehouse) |

#### Backend — ACL / Inventory (nettoyage)

| # | Fichier | Action |
|---|---------|--------|
| 4.18 | `inventory/acl/InventoryMovementWritePortAdapter.java` | Nettoyer (déjà renommé en Commit 4) |
| 4.19 | `inventory/acl/InventoryReturnStockPortAdapter.java` | Renommer `warehouseCode` → `locationCode` |
| 4.20 | `inventory/acl/InventoryStockWritePortAdapter.java` | Renommer `warehouseCode` → `locationCode` |
| 4.21 | `inventory/acl/StockToInventoryMapper.java` | Nettoyer |
| 4.22 | `inventory/acl/InventoryToStockMapper.java` | Nettoyer |
| 4.23 | `inventory/acl/StockLegacyGateway.java` | Renommer interface |
| 4.24 | `inventory/acl/StockLegacyGatewayImpl.java` | Renommer implémentation |
| 4.25 | `inventory/internal/session/SessionLifecycleService.java` — param warehouseCode | Renommer |
| 4.26 | `inventory/internal/session/SessionMovementWriter.java` — warehouseCode | Renommer |
| 4.27 | `inventory/internal/StockProjectionService.java` | Renommer méthodes |
| 4.28 | `inventory/internal/InventoryMovementAuditService.java` | Renommer |
| 4.29 | `inventory/internal/jpa/JpaInventorySessionRepositoryAdapter.java` | Nettoyer |
| 4.30 | `inventory/api/InventoryCommandService.java` | Renommer interface |
| 4.31 | `inventory/api/InventoryQueryService.java` | Renommer interface |
| 4.32 | `inventory/application/InventoryApplicationService.java` | Renommer |

#### Backend — Configuration

| # | Fichier | Action |
|---|---------|--------|
| 4.33 | `inventory/config/InventoryConfig.java` | Nettoyer références Warehouse |
| 4.34 | `config/DatabaseMigrationDependencyConfiguration.java` | Nettoyer si références |

#### Backend — Entités JPA restantes

| # | Fichier | Action |
|---|---------|--------|
| 4.35 | `domain/entity/StockLocationJpa.java` — champ `warehouse` + getter/setter | Supprimer |

#### Frontend — Modèles

| # | Fichier | Action |
|---|---------|--------|
| 4.36 | `features/stock/models/warehouse.model.ts` (interface `Warehouse`) | Supprimer |
| 4.37 | `features/stock/models/dashboard.model.ts` (`WarehouseSummary`, `WarehouseLocationLine`) | Supprimer |
| 4.38 | `features/stock/models/sales-context.model.ts` (`SalesStockContext.warehouseId`, `warehouseCode`) | Nettoyer champs |
| 4.39 | `features/stock/models/transfer.model.ts` (`sourceWarehouse`, `destinationWarehouse`) | Renommer `sourceLocationCode`, `destinationLocationCode` |
| 4.40 | `features/causal/causal.model.ts` (`CausalWarehouseSummary`) | Renommer `CausalLocationSummary` |
| 4.41 | `core/models/generated/warehouse-type.generated.ts` | Supprimer (déprécié) |

#### Frontend — Services

| # | Fichier | Action |
|---|---------|--------|
| 4.42 | `features/stock/services/warehouse.service.ts` | Supprimer (plus d'endpoint) |
| 4.43 | `features/stock/services/dashboard.service.ts` — méthode `getWarehouseSummary()` | Supprimer |
| 4.44 | `features/stock/services/location.service.ts` — param `warehouseId` | Supprimer |
| 4.45 | `features/causal/data/causal-projection.service.ts` — méthodes warehouse | Renommer |

#### Frontend — Stores

| # | Fichier | Action |
|---|---------|--------|
| 4.46 | `features/stock/stores/warehouse.store.ts` | Supprimer |
| 4.47 | `features/stock/stores/dashboard.store.ts` — signal `warehouseSummary` | Supprimer |
| 4.48 | `features/stock/stores/location.store.ts` — param `warehouseId` | Supprimer |

#### Frontend — Pages / Composants

| # | Fichier | Action |
|---|---------|--------|
| 4.49 | `features/stock/pages/location/location-tree.page.ts` — dépendance `WarehouseStore` | Nettoyer |
| 4.50 | `features/stock/pages/organization/organization-tree.page.ts` — dépendance `WarehouseStore` | Nettoyer |
| 4.51–61 | Pages receiving, reservations, returns, transfers — templates avec `warehouse` | Remplacer par `location` |
| 4.62 | `features/causal/pages/causal-timeline.page.ts` — classes CSS `.warehouse-*` | Renommer |
| 4.63 | `features/causal/pages/causal-warehouse-detail.page.ts` | Renommer `causal-location-detail` |
| 4.64 | `features/causal/pages/causal-warehouse-list.page.ts` | Renommer `causal-location-list` |
| 4.65 | `features/causal/causal.routes.ts` — chemins `warehouses` | Renommer `locations` |

#### Frontend — i18n

| # | Langue | Action |
|---|--------|--------|
| 4.66 | `en.json` | Supprimer ~25 clés warehouse, renommer l'affichage existant |
| 4.67 | `fr.json` | Supprimer ~25 clés warehouse |
| 4.68 | `ar.json` | Supprimer ~25 clés warehouse |

#### Tests — Backend

| # | Fichier | Action |
|---|---------|--------|
| 4.69–85 | ~17 fichiers de test backend | Supprimer ou adapter références Warehouse |

#### Tests — Frontend

| # | Fichier | Action |
|---|---------|--------|
| 4.86–90 | ~5 fichiers spec frontend | Adapter/nettoyer |

---

## Ordre d'exécution garantissant zéro régression fonctionnelle

```
Phase 1.6 — Inventaire (ce document) ✅ FAIT
       │
       ▼
A2 — Modèle de domaine (renommage warehouseCode → locationCode)
       │  • Aucun impact base de données
       │  • Compilation Java garantie
       │  • Tests unitaires valident
       │
       ▼
A1 — Persistance (suppression entité + repository)
       │  • Dépend de A2 (plus rien ne référence WarehouseJpa)
       │  • Suppression Java uniquement
       │  • Tests unitaires valident
       │
       ▼
A3 — Base de données (migration SQLite V4)
       │  • Dépend de A1 + A2 (aucun code JDBC/JPA ne référence ces colonnes)
       │  • Migration scriptée avec rollback
       │  • Test de migration (fresh + legacy)
       │
       ▼
A4 — Nettoyage final (DTO, controllers, frontend, i18n, tests)
       │  • Dépend de A1+A2+A3 (backend complètement nettoyé d'abord)
       │  • Puis frontend (modèles → services → stores → pages → i18n)
       │  • Enfin tests
       │
       ▼
Validation finale
   • ./mvnw clean verify
   • npx ng build --configuration=production
   • Architecture Guard : 0 violations connues
   • grep -R "warehouse" . : 0 résultats
```

---

## Estimation charges

| Sous-phase | Fichiers impactés | Effort estimé | Risque |
|------------|-------------------|---------------|--------|
| A2 (renommage domaine) | ~25 fichiers Java | ½ journée | Faible — mécanique, compilateur vérifie |
| A1 (persistance) | ~8 fichiers Java | ¼ journée | Faible — suppressions directes |
| A3 (migration DB) | ~3 fichiers Java + schema.sql | ¼ journée | Faible — scripté, testé |
| A4 (nettoyage final) | ~60 fichiers Java + ~25 fichiers TS/HTML + 3 i18n + ~20 tests | 1-2 jours | Moyen — large périmètre mais mécanique |
| **Total** | **~150 fichiers** | **2-3 jours** | **Faible** — que des suppressions/renommages |

---

## Critère de fin Option A

```
Location-first model : ACTIF et UNIQUE

MAGASIN
 ├── Rayon A
 ├── Rayon B
 └── ...

DOMICILE

Warehouse : SUPPRIMÉ
  - du code métier (A2)
  - de la persistance (A1)
  - du schéma de base de données (A3)
  - des contrats publics, frontend et tests (A4)

Architecture Guard :
  - WAREHOUSE_KNOWN_VIOLATIONS : VIDE
  - Aucune occurrence de "warehouse" (sauf commentaires historiques)
```
