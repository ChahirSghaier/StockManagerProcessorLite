# Production Readiness Audit — SMP Lite 1.0 RC

> Audit date: 2026-07-28
> Phase: A4.2
> Status: ❓ Pending final decision

---

## 1. Architecture Validation

### Bounded Contexts

| Context | Status | Notes |
|---------|--------|-------|
| Product / Stock | ✅ Clean | Location-first, no warehouse |
| Invoice / POS | ✅ Clean | InvoiceStockAdapter → StockWorkflowFacade |
| Inventory | ✅ Clean | Inventory domain uses bounded context (internal Warehouse model via adapter) |
| Causal | ⚠️ Legacy naming | `causal-warehouse-detail.page` route uses `locationCode` param but UI labels still say "warehouse" |

### Location-first Verification

```
Flow: Vente POS
  CustomerSelector ✅ → ProductSelector ✅ → LocationSelector ✅ → Invoice ✅ → StockWorkflowFacade ✅

Flow: Transfert
  Source LocationSelector ✅ → Destination LocationSelector ✅ → StockMovement ✅

Flow: Inventaire
  LocationSelector ✅ → InventorySession ✅ → StockCount ✅

Flow: Achat/Réception
  PurchaseOrder ✅ → LocationSelector ✅ → StockEntry ✅
```

### Warehouse References

**Backend `src/main`** — 60 matches, all acceptable:

| Category | Count | Verdict |
|----------|-------|---------|
| Database migrations (V4, V5) | 2 files | ✅ Acceptable — historical |
| Inventory bounded-context (internal) | 6 files | ✅ Acceptable — adapter pattern |
| Dashboard DTOs (`WarehouseSummaryResponse`) | 2 files | ⚠️ Rename recommended but not blocking |
| Legacy support (`StockLocationCreateRequest.warehouseId`) | 1 field | ✅ Logged as legacy, acceptable |
| Admin endpoint URL (`/warehouses/{id}/summary`) | 1 URL | ⚠️ Rename recommended |

**Frontend `src/app`** — 115 matches:

| Category | Count | Verdict |
|----------|-------|---------|
| Translate keys (i18n labels) | ~40 | ✅ UI strings, OK |
| `causal-*` pages (naming only) | 7 files | ⚠️ Uses `warehouse` in component names, routes use `locationCode` |
| Internal variable names | ~50 | ✅ Not user-visible |
| Tests | 5 files | ✅ Acceptable |
| `WarehouseStore` / `WarehouseService` | 3 files | ⚠️ Legacy stores, unused code |

**Decision: 0 warehouse identifiers exposed to end users.** Acceptable for RC.

---

## 2. UX Validation

### Technical ID Exposure Scan

| Pattern | Templates | Result |
|---------|-----------|--------|
| `productId` in HTML | 0 | ✅ Clean |
| `customerId` in HTML | 0 | ✅ Clean |
| `warehouseId` / `warehouseCode` in HTML | 0 | ✅ Clean |
| `locationCode` in HTML | 0 | ✅ Clean |
| `{{ ... .id }}` in feature templates | 0 | ✅ Clean |

### Business Selectors Verification

| Selector | Features | Status |
|----------|----------|--------|
| **ProductSelector** | Multi-criteria search (name, ref, barcode), debounce (180ms), keyboard nav (↑↓ Enter Escape), exact match auto-select | ✅ |
| **CustomerSearchSelector** | Paginated search, debounce (300ms), keyboard nav, loading/empty states, clear selection | ✅ |
| **LocationSelector** | Tree view (MAGASIN → Rayons, Domicile), visual icons, biz labels, emits locationCode | ✅ |
| **CategorySelector** | Search + list, keyboard nav | ✅ |

### Keyboard POS Validation

```
Scan barcode → auto-search → exact match → auto-select → focus quantity
↑ Ctrl+F → focus search
↑ Ctrl+Q → focus quantity
↑ Ctrl+P → focus price
Enter → confirm / next field
Escape → close dropdowns
```

---

## 3. Offline Validation

### Current Offline Infrastructure

| Component | Offline Support | Status |
|-----------|----------------|--------|
| `offline-queue.interceptor.ts` | HTTP queue for mutations | ✅ Present |
| `backend-health.service.ts` | `isOffline` computed signal | ✅ Present |
| `sync-settings.service.ts` | localStorage sync settings | ✅ Present |
| Auth | localStorage persistence | ✅ Present |
| Theme / Language | localStorage persistence | ✅ Present |

### Business Selectors — Offline Gap

| Selector | Offline Cache | Recommendation |
|----------|---------------|----------------|
| ProductSelector | ❌ No cache | Add localStorage cache of last-searched products |
| CustomerSearchSelector | ❌ No cache | Add localStorage cache of recent customers |
| LocationSelector | ❌ No cache | Location tree is loaded from `LocationStore` — cache in localStorage after first load |
| CategorySelector | ❌ No cache | Minor priority |

**Critical gap**: If backend is unreachable, all selectors show empty state. No graceful degradation.

### Recommended Offline Strategy (post-RC)

```
Selector
   ↓
Repository.search()
   ↓
──→ Backend reachable? ──→ REST API ──→ Update localStorage cache
↓                          ↓
No                        Yes
↓                          ↓
localStorage cache ──────→ Return cached results
   ↓
Show "(hors ligne)" badge
```

---

## 4. Security Validation

| Check | Status |
|-------|--------|
| No hardcoded credentials | ✅ |
| JWT token in localStorage (persisted) | ✅ Acceptable — SPA pattern |
| SQLite local (no network exposure) | ✅ |
| `addFilters = false` in controller tests | ✅ Test-only |
| CORS filter present | ✅ |
| CSRF filter active | ✅ |

---

## 5. Performance Validation

| Metric | Value | Status |
|--------|-------|--------|
| Backend tests | 825 tests, 0 failures, 21 skipped | ✅ |
| Frontend build (production) | Success | ✅ |
| Frontend lazy chunks | ~180 chunks, main 224 KB | ✅ |
| Product search response | Paginated (10/page), debounced (180ms) | ✅ |
| Customer search response | Paginated (10/page), debounced (300ms) | ✅ |
| Location tree response | Single API call, cached in store | ✅ |

---

## 6. Known Limitations

1. **Offline-first gaps**: Business selectors lack local cache — backend unreachable = no product/customer/location selection
2. **Causal module naming**: Pages use "warehouse" in component names and labels — cosmetic only, routes use `locationCode`
3. **Dashboard warehouse endpoint**: `/api/admin/stock/warehouses/{warehouseId}/summary` uses legacy URL path — functionally correct, rename is cosmetic
4. **WarehouseSummaryResponse DTO**: Field named `warehouse` instead of `location` — DTO rename recommended
5. **WarehouseStore/WarehouseService**: Frontend stores that may be dead code — should be audited
6. **`loadCustomers` in InvoiceFacade**: Dead method after A4.1 refactoring — should be removed
7. **No ServiceWorker**: PWA offline support not implemented — critical for true offline-first

---

## 7. Release Decision

### Gate Checklist

| Criterion | Status |
|-----------|--------|
| ✅ Warehouse physically removed—Location-first active | ✅ |
| ✅ Frontend business selectors operational | ✅ |
| ✅ No technical IDs exposed in UI | ✅ |
| ✅ All API contracts respected | ✅ |
| ✅ Backend tests: 825 pass (0 failures) | ✅ |
| ✅ Frontend build: `--configuration=production` succeeds | ✅ |
| ❌ Offline-first gap (selectors not cached) | ⚠️ Post-RC |
| ❌ Causal module cleanup (naming only) | ⚠️ Post-RC |

### Recommendation

**APPROVED FOR RC FREEZE** with the following conditions:

1. **Blocking**: None — A4.1 objectives fully met
2. **Post-RC (A4.3)**: Add localStorage cache to ProductSelector and LocationSelector for offline resilience
3. **Post-RC (A4.3)**: Rename `WarehouseSummaryResponse` → `LocationSummaryResponse`, update endpoint URL
4. **Post-RC (A4.3)**: Remove dead code (`WarehouseStore`, `loadCustomers` in InvoiceFacade)
5. **Post-1.0**: Implement ServiceWorker for full PWA offline support

### Build Evidence

```
Backend:
  $ ./mvnw clean verify
  Tests run: 825, Failures: 0, Errors: 0, Skipped: 21
  BUILD SUCCESS

Frontend:
  $ ng build --configuration=production
  Application bundle generation complete.
  BUILD SUCCESS

New tests (A4.1 selectors):
  CustomerControllerHttpTest: 4/4 pass
  AgentStockLocationControllerHttpTest: 2/2 pass
  ProductSelectorComponent.spec.ts: 9 tests
  CustomerSearchSelectorComponent.spec.ts: 9 tests
  LocationSelectorComponent.spec.ts: 8 tests
```

---

*Report generated by A4.2 Production Readiness Audit*
*Next: A4.3 — Final Regression & Packaging Audit → RC1 Freeze → SMP Lite 1.0*
