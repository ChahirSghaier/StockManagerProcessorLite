# Release Notes — SMP Lite RC1 (Location-first Baseline)

## Version
**1.0.0-rc1**

## Major Changes

### Model Migration: Warehouse → Location-first
The core stock model has been migrated from a two-level hierarchy (Warehouse → Location) to a flat Location-first model:

- **Warehouse deleted**: The `warehouse` entity, JPA repository, services, controllers, and DTOs have been removed entirely.
- **Location as root**: Locations (STORE, HOME, VEHICLE, RESERVE) are the sole stock entities. The STORE root location replaces what was previously a Warehouse.
- **All operations use `locationCode`**: Stock entry, exit, transfer, reservation, inventory, sales, purchases, and returns all reference locations directly.

### Schema Migration
- 5 schema migrations (V1–V5) covering all changes
- `warehouses` table dropped
- `warehouse_id` column dropped from `stock_locations`
- `warehouse_code` → `location_code` in `inventory_sessions` and `inventory_reservations`
- `warehouse_scope` → `location_scope` in `intent_logs`

### Domain Events Consolidation
- 12 unused domain events deleted (transfer, procurement, returns, sales)
- Events now follow consistent naming and publishing patterns

### Cleanup
- ~80 dead files removed across backend and frontend
- `@ngx-translate/http-loader` removed (unused)
- 31 auto-generated enum type files removed (frontend)
- All test suites pass

## Backward Compatibility
- No production clients exist — schema changes are breaking by design
- API endpoints renamed from `/warehouses/` to `/locations/` where applicable
- Hidden `@Deprecated` endpoint at `/warehouses/{id}/summary` kept for transitional use

## Build Verification
- `mvnw clean verify`: **819 tests, 0 failures, 0 errors** ✅
- `ng build --configuration=production`: **SUCCESS** ✅
- ArchUnit: **15 rules, 0 violations** ✅

## Known Limitations
- Frontend i18n keys still contain "warehouse" in some display translations (non-functional)
- `electron-updater` configured but no publish feed active
- ~800 i18n keys potentially orphaned (not auditable without runtime instrumentation)
