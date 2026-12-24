# SMP Lite RC1 Scope

**Release:** SMP Lite 1.0 RC1
**Status:** Release Candidate
**Scope freeze:** Applied
**Architecture validation:** PASS
**Core endpoint coverage:** 178/190 (94%)
**Endpoint audit:** 213/238 (89%), no frontend-only missing-backend calls
**Baseline:** `docs/audit/COVERAGE_BASELINE_RC1.md`

RC1 is a stabilization release. The shipped scope is limited to validated offline-first inventory, sales, setup, and administration workflows. Backend-only endpoints that are not surfaced by the RC1 frontend are documented in `docs/audit/ENDPOINT_EXCEPTION_MATRIX_RC1.md`.

## Included

### Inventory And Stock

- Stock location tree, default location, active locations, create/update/archive.
- Location product quantities and movement history.
- Stock inventory read and adjustment.
- Stock balances, per-location balances, and stock analytics backed by current dashboard endpoints.
- Inventory sessions.
- Reservations.
- Transfers.
- Returns.
- Purchase orders, suppliers, and receiving.
- Warehouse current lookup.
- Stock consistency reports and rebuild actions.

### Products

- Product CRUD.
- Product images.
- Category management.
- SKU lookup.
- Product stock movements and recent activity.
- Unit hierarchy.
- Stock availability.
- Product export.

### Invoices

- Invoice CRUD.
- Invoice line management.
- Payment management.
- Returns.
- Documents.
- Sales-by-product analytics.
- Invoice and receipt export.

### POS And Agent Sessions

- Agent session open/close/current/history.
- Admin session listing, agent session lookup, session detail, activity, and presence summary.
- POS cash configuration.

Cash movements, cash verification, and daily-session reconciliation actions are not exposed in RC1 because their backend contracts are not shipped.

### Customers

- Customer CRUD.
- Active customers and search.
- Customer insights.
- Customer segmentation.

### Auth, Setup, And License

- Login and token validation.
- Setup wizard.
- Company setup and admin company update.
- License activation, validation, and pending-payment flow.
- System health.

### Dashboard

- Main dashboard.
- Aggregate dashboard data.
- Statistics.
- Activities.
- Estimative plan.
- Settlement priorities.
- Stock health.
- Product profitability.
- Stock rotation.
- Dead stock.
- ABC analysis.
- Product health.
- Recommendations.

### Administration

- User management.
- Service definitions list/read/update/delete/bulk update/active list.
- Service execution tracking.
- Promotions.
- Audit log and audit export.
- CRM dashboard.
- Health and decision metrics.
- Explain and decision timeline.
- Causal query routes used by RC1 diagnostics.
- Intent inbox, recent intents, and intent detail where surfaced.

## Deferred To RC2

| Area | Decision |
|---|---|
| Service-definition creation | Decide whether `POST /api/admin/services/definitions` is a shipped workflow or admin-seeded only. |
| Product aliases | Decide whether backend aliases such as `/api/produits/produit/{productId}` and `/api/produits/recent` should be surfaced or retired. |
| Agent invoice listing | Decide whether `GET /api/agent/factures` needs a frontend workflow. |
| Purchase traceability | Decide whether purchase invoice endpoints should be exposed in SMP Lite. |
| POS cash movement | Define and ship backend contract before re-enabling frontend actions. |
| Daily-session reconciliation | Define and ship backend contract before re-enabling frontend actions. |
| Thermal printer backend | Define hardware printing contract before enabling printer HTTP calls. |

## Optional Deferred Work

| Area | Decision |
|---|---|
| Service revenue analytics | Deferred to RC2/1.1. |
| E-invoice compliance cards | Deferred to RC2/1.1. |
| Dashboard optimization settings | Deferred to RC2/1.1. |
| Stock-info analytics projection | Deferred until a backend contract exists. |
| Desktop health disk threshold tuning | Non-blocking operational refinement. |

## Enterprise Deferred Work

| Domain | Reason |
|---|---|
| Advanced causal workflows | Requires dedicated Enterprise UX. |
| Intent graph, correlation, kind filtering, and counts | Requires dedicated Enterprise UX. |
| Cross-domain explainability | Requires dedicated Enterprise UX. |
| Pricing analytics summary/product/service views | Enterprise analytics scope. |
| Causal and coverage system health views | Enterprise observability scope. |

## Release Success Criteria

SMP Lite 1.0 RC1 is considered validated when:

- Architecture validation passes with 0 violations.
- Installation succeeds on a clean environment.
- Existing SQLite databases upgrade without deleting customer data.
- Offline workflows pass validation.
- Critical business workflows complete successfully.
- Frontend and backend regression suites pass.
- No stale frontend calls target missing backend routes.
- No P0/P1 functional issues remain.

## Release Gates

| Gate | Evidence |
|---|---|
| Angular build | `npm run build` passes with 0 errors and 0 warnings. |
| Frontend tests | `npm test -- --watch=false --browsers=ChromeHeadless` passes, 118/118. |
| Frontend audits | `npm run ci:audit` passes. |
| Backend tests | Full backend suite passes, 818 tests. |
| SQLite bootstrap | Fresh, legacy, partial, and current databases start and migrate correctly. |
| Packaging | Backend JAR and packaged SQLite template are produced and validated. |
