# A5 — Query Pattern Compliance Matrix

## Scope
All frontend pages displaying a collection/list of data, audited against the **List Query Architecture Pattern** (`ListQuery` → `Store.updateQuery()` → `reload()` → `PagedResponse` → `BusinessSearchToolbar`).

---

## Tier 1: Fully A5-Compliant (9 pages)

| # | Page | Toolbar | updateQuery/reload | ListQuery | PagedResponse | Backend Search | Backend Pagination | Status |
|---|---|---|---|---|---|---|---|---|
| 1 | `features/invoices/pages/invoice-history.page.ts` | ✅ | ✅ `facade` | `InvoiceListQuery` | ✅ | ✅ | ✅ | **✅ A5** |
| 2 | `features/invoices/pages/invoice-drafts.page.ts` | ✅ | ✅ `facade` | `InvoiceListQuery` | ✅ | ✅ | ✅ | **✅ A5** |
| 3 | `features/products/pages/products-shell.page.ts` | ✅ | ✅ `facade` | `ProductListQuery` | Partial (`ProductPage` ≠ `PagedResponse`) | ✅ | ✅ | **⚠ Partial** |
| 4 | `features/stock/pages/transfer/admin/transfer-list.page.ts` | ✅ | ✅ `store` | `TransferListQuery` | ✅ | ✅ | ✅ | **✅ A5** |
| 5 | `features/stock/pages/receiving/receiving-list.page.ts` | ✅ | ✅ `store` | `ReceivingListQuery` | ✅ | ✅ | ✅ | **✅ A5** |
| 6 | `features/stock/pages/return/admin/return-list.page.ts` | ✅ | ✅ `store` | `ReturnListQuery` | ✅ | ✅ | ✅ | **✅ A5** |
| 7 | `features/stock/pages/reservations/reservation-list.page.ts` | ✅ | ✅ `store` | `ReservationListQuery` | ✅ | ✅ | ✅ | **✅ A5** |
| 8 | `features/users/pages/users-management.page.ts` | ✅ | ✅ `store` | `AdminUserListQuery` | ✅ | ✅ | ✅ | **✅ A5** |
| 9 | `features/admin/pages/service-executions/service-execution-list.page.ts` | ✅ | ✅ `store` | `ServiceExecutionListQuery` | ✅ | ✅ | ✅ | **✅ A5** |

**8 fully compliant, 1 partial** (ProductsShell — see Technical Debt).

---

## Tier 2: Server-Paginated, No Toolbar (10 pages)

These pages already fetch paginated data from the backend (`PagedResponse`) but use inline pagination instead of `BusinessSearchToolbar`. **Low migration cost.**

| # | Page | Toolbar | Pagination | Search | Client Filter | Migrate Priority |
|---|---|---|---|---|---|---|
| 10 | `features/causal/pages/causal-timeline.page.ts` | ❌ | Inline ✅ | No | No | Medium |
| 11 | `features/products/pages/product-categories.page.ts` | ❌ | Inline (×2) ✅ | `ngModel` | No | Medium |
| 12 | `features/stock-info/pages/stock-info.page.ts` | ❌ | Inline ✅ | No | `computed` location groups | Medium |
| 13 | `features/stock/pages/stock-location-detail.page.ts` | ❌ | Inline (×2) ✅ | No | `computed` filters | Medium |
| 14 | `features/invoices/pages/invoice-return.page.ts` | ❌ | Inline ✅ | No | `computed(filteredInvoices)` | Medium |
| 15 | `features/pos-management/pages/agent-sessions-audit.page.ts` | ❌ | Inline ✅ | `ngModel` | `computed` KPIs | Medium |
| 16 | `features/inbox/pages/inbox.page.ts` | ❌ | Inline ✅ | No | No | Low |
| 17 | `features/stock/inventory/pages/inventory-session-list/inventory-session-list.page.ts` | ❌ (custom) | None | No | No | Low |

---

## Tier 3: Flat List + Client Filter (8 pages)

These pages load all data from the backend and filter in-memory. **Require backend pagination before migration.**

| # | Page | Toolbar | Backend Pagination | Client Filter | Migrate Priority |
|---|---|---|---|---|---|
| 18 | `features/admin/pages/admin-customers.page.ts` | ❌ | ❌ | `applyFilters()` method | Low |
| 19 | `features/admin/pages/admin-promotions.page.ts` | ❌ | ❌ | None (all loaded) | Low |
| 20 | `features/admin/pages/admin-services.page.ts` | ❌ | ❌ | KPI counts only | Low |
| 21 | `features/stock/pages/stock-location-config.page.ts` | ❌ | ❌ | `computed` parent candidates | Low |
| 22 | `features/stock/inventory/pages/inventory-session-review.page.ts` | ❌ | ❌ | `computed(filteredLines)` | Low |
| 23 | `features/stock/inventory/pages/inventory-session-count.page.ts` | ❌ | ❌ | `computed(filteredLines)` | Low |
| 24 | `features/invoices/pages/invoice-print.page.ts` | ❌ | ❌ | `computed(filteredInvoices)` | Low |
| 25 | `features/causal/pages/causal-location-list.page.ts` | ❌ | ❌ | None | Lowest |
| 26 | `features/causal/pages/causal-warehouse-list.page.ts` | ❌ | ❌ | None | Lowest |

---

## Tier 4: Dashboard / KPI / Simple Lists (4 pages)

Not standard list pages; may not need full A5 migration.

| # | Page | Notes | Migrate Priority |
|---|---|---|---|
| 27 | `features/dashboard/pages/dashboard.page.ts` | Activity feed + aggregated KPIs | Lowest |
| 28 | `features/reports/pages/reports.page.ts` | Static report list | Lowest |
| 29 | `features/admin/pages/admin-consistency.page.ts` | Consistency check list | Lowest |
| 30 | `features/pos-management/pages/agent-daily-session.page.ts` | Session detail with treasury table | Lowest |

---

## Summary

| Tier | Count | Description |
|---|---|---|
| **✅ Fully A5-Compliant** | **8** | Toolbar + store/facade + backend pagination |
| **⚠ Partial** | **1** | ProductsShell (retains client-side category/stock filter) |
| **🔄 Ready for Toolbar** | **8** | Already server-paginated, just need toolbar drop-in |
| **🛠 Needs Backend First** | **9** | Flat list backend, filtering client-side |
| **📊 Non-list pages** | **4** | Dashboard/reports — may not need migration |

Total list pages audited: **30**  
Fully A5-compliant: **8 (27%)**  
Partially compliant: **1 (3%)**  
Not yet migrated: **21 (70%)**
