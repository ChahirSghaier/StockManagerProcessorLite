# Technical Debt Backlog — SMP Lite RC1

## High Priority (Next Release)

| Item | Description | Effort |
|------|-------------|--------|
| **Frontend warehouse naming** | ~22 frontend files still reference "warehouse" in component names, route paths, service methods, model interfaces, and i18n keys | 2-3 days |
| **AdminStockDashboardController cleanup** | Hidden endpoint `/warehouses/{id}/summary` and `WarehouseSummaryResponse`/`WarehouseLocationLine` DTOs still use legacy naming | 0.5 day |
| **StockChangedEventListener** | No-op listener with empty handler — either implement side effect or remove | 0.25 day |

## Medium Priority

| Item | Description | Effort |
|------|-------------|--------|
| **i18n key cleanup** | ~800-1200 orphaned translation keys in en.json/fr.json/ar.json (~55% of total) | 1 day |
| **pdfbox dependency** | 2.4MB test-only dependency for PDF validation — could use lighter assertion | 0.5 day |
| **electron-updater publish feed** | Package installed but no `build.publish` configured — auto-update is a no-op | 0.5 day |
| **Repository unused methods** | ~18 custom query methods across 10 repositories are never called (e.g., `findBySource`, `countByActifTrue`) | 0.5 day |
| **V3 migration legacy SQL** | `V3_LegacySchemaCleanupMigration` still contains legacy `produits` table references | 0.25 day |

## Low Priority (Nice to Have)

| Item | Description | Effort |
|------|-------------|--------|
| **Cleanup stale test TODOs** | Multiple tests have TODO comments and unused fixture data | 0.5 day |
| **Consolidate duplicate mappers** | `StockToInventoryMapper`, `InventoryToStockMapper` have overlapping responsibilities | 1 day |
| **Simplify `SetupBootstrapService`** | 500+ lines, does migration + bootstrap — could be split | 1 day |
| **Remove `V3_LegacySchemaCleanupMigration`** | After all clients migrate past V3, this can be dropped | 0.25 day |
| **ArchUnit rule for dead code** | Add automated check that flags orphaned `@Service`/`@Component` beans | 1 day |

## Won't Fix (Intentionally Kept)

| Item | Reason |
|------|--------|
| `StockLocationPolicy` (deprecated) | Still referenced by `StockLocationHierarchyMigrationService` |
| Legacy `StockLocationCreateRequest.warehouseId` field | `@Deprecated` but still used by legacy frontend calls |
| `StockChangedEvent` | Published by 2 callers but only consumed by empty listener — event may be needed for future integration |
| `InventorySalesPortAdapter` | Dead but harmless — implements no interface, zero injection sites |
| `ProductCatalogACL` | Dead but harmless — zero injection sites |

## Cumulative Debt Estimate

| Category | Items | Estimated Effort |
|----------|-------|-----------------|
| High | 3 | 3 days |
| Medium | 6 | 2.75 days |
| Low | 5 | 2.75 days |
| **Total** | **14** | **~8.5 days** |
