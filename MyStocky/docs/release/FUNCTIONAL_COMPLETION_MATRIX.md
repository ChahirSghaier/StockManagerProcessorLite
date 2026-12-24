# SMP Lite 1.0 — Functional Completion Matrix

> Generated: Phase A5 — 28/07/2026
> Scope: 88 pages across 15 feature modules

---

## Legend

| Symbol | Meaning |
|--------|---------|
| ✅ | Fully implemented |
| ⚠️ | Partially implemented |
| ❌ | Not implemented |
| — | Not applicable |

---

## 1. Welcome / Setup / Auth / License

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| WelcomePage | `/welcome` | — | ✅ | — | — | — | — | — | Static presentation |
| SetupWizardPage | `/setup` | ✅ | — | — | — | — | — | — | Multi-step setup (company, admin, location, business, license) |
| LoginPage | `/login` | — | ✅ | — | — | — | — | — | Auth form |
| LicenseActivationPage | `/license-activation` | — | ✅ | — | — | — | — | — | License key input + activation |

---

## 2. Dashboard

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| DashboardPage | `/app/dashboard` | — | ✅ | — | — | — | — | ✅ | KPI cards + admin/agent role split. Business context filter. Missing: search across dashboard data |

---

## 3. Products

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| ProductsShellPage | `/app/products` | — | ✅ | — | — | ✅ | ❌ | ✅ | Debounced search works. **Missing pagination** — list can grow large |
| ProductCreatePage | `/app/products/create` | ✅ | — | — | — | — | — | — | Full create form with image manager |
| ProductCategoriesPage | `/app/products/categories` | ✅ | ✅ | ✅ | ✅ | — | — | — | Uses ProductSelectorComponent. Full CRUD on category assignments |
| ProductPricingPage | `/app/products/:productId/pricing` | ✅ | ✅ | ✅ | — | — | — | — | Pricing config per product |
| ProductUnitsPage | `/app/products/:productId/units` | ✅ | ✅ | ✅ | — | — | — | — | Unit hierarchy config |
| ProductAuditPage | `/app/products/:productId/audit` | — | ✅ | — | — | — | — | — | Audit trail |
| ProductDetailPage | `/app/products/:productId` | — | ✅ | ✅ | ✅ | — | — | — | Detail + movements timeline + archive |

---

## 4. Invoices

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| InvoicesShellPage | `/app/invoices` | — | — | — | — | — | — | — | Shell/router outlet only |
| QuickSalePage | `/app/invoices/quick-sale` | ✅ | — | — | — | ✅ | — | — | Product selector for quick POS |
| InvoiceDraftsPage | `/app/invoices/drafts` | — | ✅ | — | ✅ | — | — | — | **Missing search + pagination** |
| SalesInvoiceDetailPage | `/app/invoices/sale/:invoiceId` | — | ✅ | — | — | — | — | — | Detail view with payment tracker |
| SalesInvoicePage | `/app/invoices/sale` | ✅ | — | — | — | ✅ | — | — | Full invoice creation with product selector |
| InvoiceHistoryPage | `/app/invoices/history` | — | ✅ | — | ✅ | — | ❌ | ✅ | Business context filter. **Missing search + pagination** |
| InvoiceReturnPage | `/app/invoices/returns` | ✅ | — | — | — | — | — | — | Return creation |
| InvoicePrintPage | `/app/invoices/print` | — | ✅ | — | — | — | — | — | Print layout |

---

## 5. Stock

### 5.1 Stock Overview & Operations

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| StockPage | `/app/stock` | — | — | — | — | — | — | — | Shell/redirect only |
| DashboardPage (stock) | `/app/stock/dashboard` | — | ✅ | — | — | — | — | — | KPI summary |
| StockEntryPage | `/app/stock/entry` | ✅ | — | — | — | — | — | — | **Uses productId route param** — should use ProductSelector |
| StockExitPage | `/app/stock/exit` | ✅ | — | — | — | — | — | — | **Uses productId route param** — should use ProductSelector |
| ProductMovementPage | `/app/stock/movements/:productId` | — | ✅ | — | — | — | — | — | Movement timeline for product |

### 5.2 Transfer

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| TransferPage | `/app/stock/transfers` | ✅ | — | — | — | — | — | — | Agent quick transfer |
| TransferListPage | `/app/stock/transfers/list` | — | ✅ | — | — | — | ❌ | ✅ | Status pills. **Missing pagination** |
| TransferCreatePage | `/app/stock/transfers/new` | ✅ | — | — | — | — | — | — | Admin transfer creation |
| TransferDetailPage | `/app/stock/transfers/:id` | — | ✅ | ✅ | — | — | — | — | Status transitions |

### 5.3 Receiving

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| ReceivingListPage | `/app/stock/receiving` | — | ✅ | — | — | — | ❌ | ✅ | Status pills. **Missing pagination** |
| ReceivingCreatePage | `/app/stock/receiving/new` | ✅ | — | — | — | — | — | — | Purchase order creation |
| ReceivingDetailPage | `/app/stock/receiving/:id` | — | ✅ | ✅ | — | — | — | — | Status transitions |

### 5.4 Return

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| ReturnListPage | `/app/stock/returns` | — | ✅ | — | — | — | ❌ | ✅ | Status pills. **Missing pagination** |
| ReturnCreatePage | `/app/stock/returns/new` | ✅ | — | — | — | — | — | — | Return creation |
| ReturnDetailPage | `/app/stock/returns/:id` | — | ✅ | ✅ | — | — | — | — | Status transitions |

### 5.5 Reservations

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| ReservationListPage | `/app/stock/reservations` | — | ✅ | — | — | ✅ | ❌ | — | Debounced search. **Missing pagination** |
| ReservationCreatePage | `/app/stock/reservations/new` | ✅ | — | — | — | — | — | — | Create reservation |
| ReservationDetailPage | `/app/stock/reservations/:id` | — | ✅ | ✅ | — | — | — | — | Status transitions |

### 5.6 Inventory Sessions (Stocktake)

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| InventorySessionListPage | `/app/stock/inventory` | — | ✅ | — | — | — | — | ✅ | Full filter component |
| InventorySessionCreatePage | `/app/stock/inventory/new` | ✅ | — | — | — | — | — | — | Create session |
| InventorySessionDetailPage | `/app/stock/inventory/:id` | — | ✅ | — | — | — | — | — | Detail + summary + lines |
| InventorySessionCountPage | `/app/stock/inventory/:id/count` | ✅ | ✅ | — | — | ✅ | — | — | Search within count |
| InventorySessionReviewPage | `/app/stock/inventory/:id/review` | — | ✅ | ✅ | — | — | — | ✅ | Tab filters |

### 5.7 Locations & Organization

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| StockLocationConfigPage | `/app/stock/locations` | ✅ | ✅ | ✅ | — | — | — | — | Multi-mode (list/new/config) |
| StockLocationDetailPage | `/app/stock/locations/:locationCode` | — | ✅ | — | — | — | — | — | Detail + stock list. **Missing product search** |
| OrganizationTreePage | `/app/stock/organization` | ✅ | ✅ | — | ✅ | — | — | — | Tree view, confirm delete |
| CountPage | `/app/stock/counts` | ✅ | ✅ | ✅ | — | — | — | ✅ | Location selector filter |

---

## 6. Admin

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| AdminServicesPage | `/app/admin/services` | — | ✅ | — | — | — | — | — | Service list with KPI |
| ServiceExecutionListPage | `/app/admin/service-executions` | — | ✅ | — | — | — | ❌ | ✅ | Status pills. **Missing pagination** |
| ServiceExecutionCreatePage | `/app/admin/service-executions/new` | ✅ | — | — | — | — | — | — | Create execution |
| ServiceExecutionDetailPage | `/app/admin/service-executions/:id` | — | ✅ | ✅ | — | — | — | — | Status transitions |
| AdminPromotionsPage | `/app/admin/promotions` | — | ✅ | — | ✅ | — | — | — | List with KPI + delete |
| AdminCustomersPage | `/app/admin/customers` | — | ✅ | — | ✅ | — | — | — | List with KPI + delete |
| AdminDecisionPage | `/app/admin/decisions` | — | ✅ | — | — | — | — | — | Decision metrics |
| ExplainPage | `/app/admin/explain` | — | ✅ | — | — | — | — | — | Entity explainer |
| PricingAnalyticsPage | `/app/admin/pricing-analytics` | — | ✅ | — | — | — | — | — | Analytics dashboard |
| AdminQueuePageComponent | `/app/admin/queue` | — | ✅ | — | — | — | — | — | Queue monitor |
| AdminHealthPage | `/app/admin/health` | — | ✅ | — | — | — | — | — | Health check |
| AdminConsistencyPage | `/app/admin/stock/consistency` | — | ✅ | ✅ | — | — | — | — | Consistency checks + fix |
| AdminCrmDashboardPage | `/app/admin/crm-dashboard` | — | ✅ | — | — | — | — | — | CRM KPIs |
| AdminDiagnosticPage | `/app/admin/diagnostic` | — | ✅ | — | — | — | — | — | System diagnostic |
| AdminBackupPage | `/app/admin/backup` | ✅ | ✅ | — | — | — | — | — | Trigger backup + list |
| AdminOfflineSettingsPage | `/app/admin/offline-settings` | — | ✅ | ✅ | — | — | — | — | Settings form |

---

## 7. Settings

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| SettingsPage | `/app/settings` | — | ✅ | ✅ | — | — | — | — | General settings |
| CompanyPage | `/app/settings/company` | — | ✅ | ✅ | — | — | — | — | Company info form |
| PrinterSettingsPage | `/app/settings/printer` | — | ✅ | ✅ | — | — | — | — | Printer config |
| ScannerSettingsPage | `/app/settings/scanner` | — | ✅ | ✅ | — | — | — | — | Scanner config |
| StampSettingsPage | `/app/settings/stamp` | — | ✅ | ✅ | — | — | — | — | Digital stamp config |
| SystemHealthPage | `/app/settings/system` | — | ✅ | — | — | — | — | — | System health |

---

## 8. Causal (Traceability / Analysis)

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| CausalShellPage | `/app/causal` | — | — | — | — | — | — | — | Shell/outlet |
| CausalTimelinePage | `/app/causal/timeline` | — | ✅ | — | — | — | — | — | Event timeline |
| CausalDiffPage | `/app/causal/diff` | — | ✅ | — | — | — | — | — | Diff comparison |
| CausalTracePage | `/app/causal/trace` | — | ✅ | — | — | — | — | — | Trace path |
| CausalExplainPage | `/app/causal/explain` | — | ✅ | — | — | — | — | — | Explanation |
| CausalEffectPage | `/app/causal/effect` | — | ✅ | — | — | — | — | — | Effect analysis |
| CausalMovementDetailPage | `/app/causal/movements/:movementId` | — | ✅ | — | — | — | — | — | Movement detail + graph |
| CausalWarehouseListPage | `/app/causal/warehouses` | — | ✅ | — | — | — | — | — | **Needs rename → locations** |
| CausalWarehouseDetailPage | `/app/causal/warehouses/:locationCode` | — | ✅ | — | — | — | — | — | **Needs rename → locations** |

---

## 9. Users

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| UsersManagementPage | `/app/users` | — | ✅ | — | ✅ | — | — | — | List with KPI + delete. **Missing search + pagination** |
| UserCreatePage | `/app/users/create` | ✅ | — | — | — | — | — | — | Create form |
| UserDetailPage | `/app/users/:userId` | — | ✅ | ✅ | — | — | — | — | Detail + edit |

---

## 10. Inbox / Stock Info / POS / Reports

| Page | Route | C | R | U | D | Search | Pagination | Filters | Notes |
|------|-------|---|---|---|---|--------|------------|---------|-------|
| InboxPage | `/app/inbox` | — | ✅ | — | — | — | — | — | Entry list with badges |
| StockInfoPage | `/app/stock-info` | — | ✅ | — | — | — | — | — | Stock info dashboard |
| AgentDailySessionPage | `/app/pos-management/daily-session` | ✅ | ✅ | — | — | — | — | — | Open/close session |
| AgentSessionDetailPage | `/app/agent-sessions/:sessionId` | — | ✅ | — | — | — | — | — | Session detail + KPI |
| AgentSessionsAuditPage | `/app/agent-sessions` | — | ✅ | — | — | — | — | — | Audit list |
| ReportsPage | `/app/reports` | — | ✅ | — | — | — | — | — | Reports |
| EntityViewPage | `/app/entity/:resourceKey` | — | ✅ | — | — | — | — | — | Generic entity viewer |

---

## Summary Statistics

| Metric | Count | Percentage |
|--------|-------|------------|
| **Total pages** | **88** | 100% |
| Create (C) | 29 | 33% |
| Read (R) | 68 | 77% |
| Update (U) | 18 | 20% |
| Delete (D) | 7 | 8% |
| Search | 6 | 7% |
| Pagination | 0 | 0% |
| Filters | 10 | 11% |

---

## Critical Gaps

| Gap | Pages Affected | Impact | Priority |
|-----|---------------|--------|----------|
| ❌ **No pagination anywhere** | ProductsShell, InvoiceDrafts, InvoiceHistory, TransferList, ReceivingList, ReturnList, ReservationList, ServiceExecutionList, UsersManagement | Lists become unusable with >100 items | **HIGH** |
| ⚠️ **Search missing on list pages** | InvoiceDrafts, InvoiceHistory, TransferList, ReceivingList, ReturnList, ServiceExecutionList, UsersManagement, StockLocationDetail products | Users must scroll/search manually | **HIGH** |
| ❌ **ProductId in URL params** | StockEntryPage, StockExitPage, ProductMovementPage | Technical ID exposed in URL | **MEDIUM** |
| ❌ **productId displayed in Causal** | causal-diff-compare.component, graph-renderer.component | Raw PK shown to user | **MEDIUM** |
| ⚠️ **Causal "warehouse" naming** | CausalWarehouseListPage, CausalWarehouseDetailPage, routes | Inconsistent with Location model | **LOW** |
| ⚠️ **No Supplier selector** | ReceivingCreatePage, PurchaseOrder forms | No supplier search component | **MEDIUM** |
| ⚠️ **No Employee/User selector** | User-related assignments | No user search component | **LOW** |

---

## Recommendations by Priority

### P0 — Pagination (all list pages)
Backend already supports pagination (`Pageable`, `Page`). Need to add `ngb-pagination` or custom paginator to all list templates + wire to backend `page`/`size` params.

### P1 — Search (list pages)
Backend `search-paged` pattern already exists for Products, Customers, Categories. Replicate for all entity lists.

### P2 — ProductId in stock entry/exit routes
Replace `productId` route params with product code/SKU. Use `ProductSelectorComponent` inline when product is needed.

### P3 — Causal productId display
In `causal-diff-compare` and `graph-renderer`, resolve `productId` to product designation/name via backend or store.

### P4 — Causal rename
`causal-warehouse-*` → `causal-location-*` (routes + components + labels).
