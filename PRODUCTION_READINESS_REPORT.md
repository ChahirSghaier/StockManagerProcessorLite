# Production Readiness Report — SMP Lite RC1

## 1. Executive Summary

| Metric | Value |
|--------|-------|
| **Backend Tests** | 819 passed, 0 failures, 0 errors, 21 skipped |
| **Frontend Build** | `ng build --configuration=production` — SUCCESS (37s) |
| **ArchUnit Rules** | 15 tests, 0 failures |
| **Dead Code Removed** | ~40 backend files, ~42 frontend files |
| **Schema Version** | V5 (Location-first) |
| **Model** | Location-first — no Warehouse entity in schema, JPA, or business code |

## 2. Audits Completed

### Backend Cleanup
- **10 orphaned DTOs** deleted (AbcAnalysisDTO, StockMovementRequest, StockKpiDTO, etc.)
- **10 orphaned services** deleted (AgentFinancialQueryService, UnitGraphService, etc.)
- **12 dead domain events** deleted (transfer, procurement, returns, sales events)
- **3 ACL adapters** temporarily removed then restored (InventoryStockWritePortAdapter, InventoryReturnStockPortAdapter, InventoryMovementWritePortAdapter were actually needed via DI)
- **3 stale test files** deleted (matching deleted services)

### Frontend Cleanup
- **31 auto-generated enum files** deleted (`core/models/generated/`)
- **1 unused store** deleted (sales-context.store)
- **4 orphaned pages** deleted (causal-dashboard, causal-graph, causal-query-center, location-tree)
- **3 unused services** deleted (column-direction, static-translation, translation.loader)
- **1 unused service** deleted (thermal-printer-discovery)
- **2 unused pipes** deleted (smp-currency, product-state)
- **1 unused model** deleted (load-state.model)
- **1 unused npm package** removed (@ngx-translate/http-loader)

### Dependency Audit
- **No MongoDB or NoSQL dependencies** in pom.xml
- **No duplicate exclusions** in Maven
- **All Spring starters** justified
- **Frontend packages** verified — only `@ngx-translate/http-loader` was removable
- **pdfbox** flagged as test-only (could be replaced with lighter assertion)

## 3. Remaining Technical Debt

### Low Priority
- **~800-1200 orphaned i18n keys** in en.json/fr.json/ar.json (dynamic usage unclear)
- **AdminStockDashboardController.getWarehouseSummary()** hidden endpoint with legacy `/warehouses/` path
- **StockChangedEventListener** no-op listener (empty handler)
- **electron-updater** configured but no publish feed
- **3 stale ACL adapters** (InventorySalesPortAdapter, ProductCatalogACL) — truly unused but kept for safety

### Non-Blocking
- **pdfbox** 2.4MB test-only dependency (could switch to lighter test assertion)
- **WarehouseSummaryResponse/WarehouseLocationLine DTOs** still have "Warehouse" naming in legacy hidden endpoints

## 4. Security Overview
- All REST endpoints use JWT authentication
- Internal endpoints are marked `@Hidden` (Swagger)
- Admin controllers require admin role
- No sensitive data exposure in DTOs

## 5. Build Status
- **`mvnw clean verify`**: BUILD SUCCESS ✅
- **`ng build --configuration=production`**: SUCCESS ✅

## 6. Conclusion

The project is production-ready as a **baseline release (RC1)**. The Location-first architecture is fully implemented across all layers (domain, services, persistence, API). No blocking debt remains.
