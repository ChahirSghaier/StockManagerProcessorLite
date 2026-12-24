# SMP Lite — Phase 2 Backend Rebuild

## Goal
Complete A1 — Warehouse infrastructure removal: delete WarehouseJpa, JpaWarehouseRepository, warehouses table, and all JPA associations without changing business behavior.

## Constraints & Preferences
- A1 scope strictly structural: no new features, no API changes, no renames beyond what's already done.
- No modifications to SQLite schema without a dedicated migration (V4).
- Known violations list in ArchUnit tests must be updated to reflect deleted classes.

## Progress
### Done
- **A2 — Domain `warehouseCode` → `locationCode` rename**: Fully completed and validated. 860 tests passed, 0 failures. All domain models, events, API interfaces, internal services, ACL adapters, mappers, and gateways aligned on `locationCode`.
- **A1.1 — Core JPA deletion**: Deleted `WarehouseJpa.java`, `JpaWarehouseRepository.java`. Removed `warehouse` field from `StockLocationJpa.java`.
- **A1.2 — Service/resolver deletion**: Deleted `SystemWarehouseResolver` (interface + impl), `WarehouseService`, `AdminWarehouseController`, `WarehouseResponse` DTO.
- **A1.3 — Reference cleanup**: Updated `SetupBootstrapService`, `StockLocationAdminService`, `SalesStockLocationResolver`, `StockLocationDashboardService`, `StockToInventoryMapper`, `InventoryConfig`, `InventorySessionFactory`, `InventorySessionController`, `LocationTreeService` (removed `findByWarehouse_Code`), `JpaStockLocationRepository` (removed `findByWarehouse_Code`).
- **A1.4 — SQLite migration**: Created `V4_RemoveWarehouseTableMigration.java`. Updated `schema.sql`. Bumped `LATEST_SCHEMA_VERSION` to 4.
- **A1.5 — Test files & validation**: Updated all affected tests. **859 tests, 0 failures, 0 errors, BUILD SUCCESS**.

## Key Decisions
- **StockLocationJpa replaces WarehouseJpa as root entity**: `StockLocationJpa` no longer has a `warehouse` association.
- **`"DEFAULT"` hardcoded in `InventorySessionController`**: Replaced `warehouseResolver.getCurrentWarehouseId()` with `"DEFAULT"` literal.
- **ArchUnit known violations cleared**: Updated allowed packages to only `/services/database/`.

## Next Steps
1. Run `npx ng build --configuration=production` for frontend validation.
2. Run full audit: `grep -R "WarehouseJpa"` → 0, `grep -R "warehouse_id"` → 0 outside migrations, `grep -R "warehouseCode"` → 0 in business code.
3. Commit A1 changes.
4. Begin A3 — SQLite schema cleanup and A4 — final dead code removal.

## Relevant Files
### A1 — Deleted files
- `domain/entity/WarehouseJpa.java`
- `domain/jparepo/JpaWarehouseRepository.java`
- `services/system/SystemWarehouseResolver.java`
- `services/admin/WarehouseService.java`
- `controllers/AdminWarehouseController.java`
- `dto/admin/WarehouseResponse.java`
- `inventory/domain/session/port/SystemWarehouseResolver.java`
- `inventory/internal/session/SimpleWarehouseResolver.java`

### A1 — Modified files (main source)
- `domain/entity/StockLocationJpa.java` — removed `warehouse` field
- `domain/location/LocationFactory.java` — removed `WarehouseJpa` parameter
- `domain/jparepo/JpaStockLocationRepository.java` — removed `findByWarehouse_Code`, added `findByTypeAndParentIsNull`
- `services/SetupBootstrapService.java` — `ensureDefaultWarehouse()` → `ensureDefaultLocation()`
- `services/produit/StockLocationAdminService.java` — removed warehouse lookups
- `services/produit/LocationTreeService.java` — removed `findByWarehouse_Code` usage
- `services/stock/SalesStockLocationResolver.java` — replaced `JpaWarehouseRepository` with `JpaStockLocationRepository`
- `services/stock/StockLocationDashboardService.java` — replaced `JpaWarehouseRepository` with `JpaStockLocationRepository`
- `inventory/acl/StockToInventoryMapper.java` — removed `toWarehouse(WarehouseJpa)`
- `inventory/config/InventoryConfig.java` — removed `SystemWarehouseResolver` injection
- `inventory/domain/session/InventorySessionFactory.java` — removed `warehouseResolver` field
- `controllers/InventorySessionController.java` — replaced with `"DEFAULT"`
- `controllers/SetupController.java` — method rename
- `services/database/DatabaseVersionService.java` — `LATEST_SCHEMA_VERSION` 3 → 4
- `services/database/V4_RemoveWarehouseTableMigration.java` — new migration
- `resources/schema.sql` — removed warehouses table, `warehouse_id`, index

### A1 — Modified files (test source)
- `services/stock/SalesStockLocationResolverTest.java`
- `domain/location/LocationFactoryIntegrationTest.java`
- `domain/location/LocationFactoryTest.java`
- `services/produit/StockLocationAdminServiceTest.java`
- `services/produit/LocationTreeServiceTest.java`
- `services/stock/StockLocationDashboardServiceTest.java`
- `controllers/InventorySessionControllerHttpTest.java`
- `services/database/SQLiteSchemaMigrationRunnerTest.java`
- `UnitArchitectureGuardTest.java`
