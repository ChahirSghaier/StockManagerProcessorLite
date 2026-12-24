# A5 — Technical Debt Register

## Priority Legend
- **P0**: Blocks architecture consistency, must fix before next phase
- **P1**: Significant inconsistency, should fix soon
- **P2**: Minor inconsistency, fix opportunistically
- **P3**: Cosmetic / nice-to-have

---

## P0 — Architecture Blockers

### P0.1 — ProductsShell `filteredProducts()` client-side computed
- **File:** `features/products/pages/products-shell.page.ts`
- **Issue:** Retains `filteredProducts` computed that applies category + stock status filters client-side on top of server-paginated data (violation of rule A5).
- **Impact:** Products displayed after client-side filtering represent an **incorrect subset** of what the server paginated. The server may have returned 20 products matching `search=foo`, but `filteredProducts` hides some of them, leaving the user with fewer than 20 items and no way to navigate to the hidden ones.
- **Fix:** Add `categoryId` and `stockStatus` to HTTP params so the backend filters before pagination. The `ProductListQuery` already defines these fields — the service and backend just need to implement them.
- **Risk:** High — incorrect data display.

### P0.2 — `ProductPage` diverges from `PagedResponse`
- **Files:**
  - `features/products/data/product.repository.ts` (defines `ProductPage`)
  - `features/products/services/product-facade.service.ts` (consumes `ProductPage`)
- **Issue:** `ProductPage` uses `number` (not `page`), `size` (not `pageSize`), and lacks `hasNext`/`hasPrevious`. This means:
  - Shared components like `SmpPaginationComponent` cannot be used with product lists without an adapter
  - Developers must remember two different interfaces for the same concept
- **Fix:** Either:
  - (a) Refactor backend `/api/produits` to return `PagedResponse<ProduitResponse>` matching the frontend model, or
  - (b) Create a type alias `ProductPage = PagedResponse<ProductSummary>` and map fields.
- **Risk:** High — blocks toolbar integration for product lists.

---

## P1 — Significant Inconsistencies

### P1.1 — `sort` and `direction` dead fields on `ListQuery`
- **File:** `core/models/list-query.model.ts`
- **Issue:** `sort?: string` and `direction?: 'ASC' | 'DESC'` are defined on the base `ListQuery` but **never read or sent** by any service. Zero occurrences of `query.sort` or `query.direction` across the entire frontend.
- **Fix:** Either implement sort/direction in all services+HttpParams, or remove from the base interface.
- **Recommendation:** Remove them — sorting requirements are too domain-specific to be standardized at the base level.

### P1.2 — `InvoiceListQuery` uses French field name `statut`
- **File:** `features/invoices/models/invoice-list-query.model.ts`
- **Issue:** Extra fields use `statut` (French) while every other `ListQuery` extension uses `status` (English). This creates confusion and prevents generic parameter handling.
- **Fix:** Rename `statut` → `status` and update invoice backend param mapping.
- **Risk:** Low — controlled change, affects only invoices.

### P1.3 — Three different `HttpParams` construction patterns
- **Issue:** The codebase has 3+ patterns for building `HttpParams` from a query object:
  - Pattern A: Manual `.set()` chains (6 services) — repetitive, error-prone
  - Pattern B: `toParams()` with `reduce` (3 services) — cleaner, filters empties
  - Pattern C: `toParams()` with defaults merge (3 services) — most reusable
- **Fix:** Create a shared `toHttpParams(query: ListQuery, extra?: Record<string, unknown>): HttpParams` utility function and migrate all services to use it.
- **Risk:** Low — mechanical refactor, no behavior change.

### P1.4 — Missing HTTP tests for 9 A5-compliant backend endpoints
- **Issue:** The following endpoints have pagination/search/filters but **no HTTP test coverage**:
  - `PurchaseOrderController (admin/)` — GET `/api/admin/procurement/purchase-orders`
  - `AgentFactureController` — GET `/api/agent/factures`
  - `AdminDailySessionController` — 3 endpoints
  - `AgentDailySessionController` — GET `/api/agent/daily-sessions/history`
  - `IntentLogController (admin/)` — 3 endpoints
  - `CategorieController` — GET `/api/categories/{id}/produits`
- **Risk:** Medium — pagination contract changes could break the frontend without detection.

### P1.5 — 20 backend endpoints still return flat `List` (no pagination)
- **Issue:** Controllers for suppliers, customers (non-paged), inventory sessions, categories, service definitions, promotions, notifications, and several sub-resource lookups still return `List<T>` without pagination parameters.
- **Impact:** Frontend pages consuming these endpoints must either load all data (performance risk) or implement client-side pagination (A5 violation).
- **Note:** Many of these are low-volume domains (service definitions, promotions, categories) where pagination is less critical. Higher-volume ones (customers, inventory sessions) should be prioritised.
- **Risk:** Medium for high-volume domains.

---

## P2 — Minor Inconsistencies

### P2.1 — `AdminUserStore` exposes `query` as readonly, `ServiceExecutionStore` exposes `queryState` as mutable
- **Files:** `features/users/stores/admin-user.store.ts`, `features/admin/stores/service-execution.store.ts`
- **Issue:** Inconsistent signal access patterns across stores.
- **Fix:** Standardize to `readonly query = this.queryState.asReadonly()` across all stores.

### P2.2 — `ProductFacadeService` uses `state` instead of `queryState`
- **File:** `features/products/services/product-facade.service.ts`
- **Issue:** Inconsistent naming — `state` vs `queryState`.
- **Fix:** Rename to `queryState` for consistency.

### P2.3 — `AdminUserRepository` manually maps PagedResponse
- **File:** `features/users/data/admin-user.repository.ts` (lines 25-46)
- **Issue:** Manually builds `PagedResponse<AdminUser>` from the HTTP response body instead of relying on typed `http.get<PagedResponse<AdminUser>>`.
- **Fix:** If the backend response already matches `PagedResponse` structure, the manual mapping is unnecessary.

### P2.4 — `InvoiceRepository` has two list methods with different overloads
- **File:** `features/invoices/data/invoice.repository.ts`
- **Issue:** `list()` uses `InvoiceListFilter` while `listByQuery()` uses `InvoiceListQuery` — dual paths for the same concept.
- **Fix:** Consolidate to a single method.

### P2.5 — UsersManagement KPI computed on page scope
- **File:** `features/users/pages/users-management.page.ts`
- **Issue:** `activeUserCount()` and `suspendedUserCount()` filter `store.users()` (current page only), not the entire dataset.
- **Fix:** Create backend `/api/admin/users/stats` endpoint.
- **See:** Existing docs reference in `docs/release/FUNCTIONAL_COMPLETION_MATRIX.md`.

---

## P3 — Cosmetic / Nice-to-Have

### P3.1 — 17 pages still import `FormsModule` for `[(ngModel)]` on filter inputs
- **Issue:** These are pages that would become `FormsModule`-free after `BusinessSearchToolbar` integration.
- **Fix:** Migrate to toolbar → remove `FormsModule` import.

### P3.2 — `admin-customers.page.ts` uses `applyFilters()` mutable method instead of `computed`
- **File:** `features/admin/pages/admin-customers.page.ts`
- **Issue:** Uses a regular method that mutates a signal, rather than a reactive `computed`.
- **Fix:** Convert to `computed` or migrate to server-driven pattern.

### P3.3 — `inventory-session-list.page.ts` uses custom toolbar instead of `BusinessSearchToolbar`
- **File:** `features/stock/inventory/pages/inventory-session-list/inventory-session-list.page.ts`
- **Issue:** Has `<app-inventory-toolbar>` and `<app-inventory-filters>` — bespoke components.
- **Fix:** Replace with `BusinessSearchToolbarComponent`.

---

## Debt Summary

| Priority | Count | Key Items |
|---|---|---|
| **P0** | 2 | ProductsShell client filter, ProductPage divergence |
| **P1** | 5 | Dead sort/direction, statut→status, HttpParams patterns, missing HTTP tests, 20 flat-list endpoints |
| **P2** | 5 | Signal access inconsistency, naming, manual mapping, dual invoice methods, KPI page-scope |
| **P3** | 3 | FormsModule usage, mutable filter method, custom toolbar |
| **Total** | **15** | |
