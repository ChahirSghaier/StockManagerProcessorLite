# Frontend API Alignment - RC1.8

## Purpose

This document records the frontend-to-backend endpoint alignment completed during RC1.8 stabilization.

The frontend uses Angular `HttpClient` through `ApiUrlService`; no Axios client is present in `MyStocky/src/app`.

## Mapping Table

The routes below were checked against the current Spring controllers. The examples discussed during triage are included, but the final mapping follows the backend that is actually shipped in RC1.8.

| Previous or suspected frontend endpoint | Current backend endpoint | Action |
|---|---|---|
| `/warehouse/current` | `/api/admin/warehouse/current` | Kept current frontend route through `WarehouseService`; backend still exposes the admin route. |
| `/warehouses/current` | Not exposed in RC1.8 | Not used; changing to this route would create a 404. |
| `/locations/default` | `/api/admin/stock/locations/default` | Kept current frontend route through stock location services. |
| `/locations/default-location` | Not exposed in RC1.8 | Not used; no backend mapping exists. |
| `/inventory/MAGASIN` | `/api/admin/stock/inventory/{locationId}` | Kept parameterized location route; `MAGASIN` is treated as a location id/code when needed, not as a route suffix. |
| `/inventories/{type}` | Not exposed in RC1.8 | Not used; no backend mapping exists. |
| `/stock/locations` | `/api/admin/stock/locations/tree?warehouseId={warehouseId}` | Existing tree lookup already uses `warehouseId` as an optional query parameter. |
| `/stock/locations` | `/api/admin/stock/locations/active` | Existing active-location lookup already targets the current backend route. |
| `POST /stock/locations` | `POST /api/admin/stock/locations` | Existing create-location call already targets the current backend route. |
| `/intent/inbox` | `/api/admin/intents/inbox` | Updated intent clients to the admin intent route. |
| `/intent/status/{id}` | Not exposed in RC1.8 | Removed dead status methods instead of calling a missing backend route. |
| `GET /admin/intents` for recent list | `/api/admin/intents/recent` | Updated intent and causal clients to the explicit recent route. |
| `/admin/explain/decision/{entityType}/{entityId}` with hand-built query strings | Same endpoint with `HttpParams` | Kept backend route and normalized frontend parameter handling. |
| `/api/printers/*` | Not exposed in RC1.8 | Removed production HTTP calls; thermal printer hardware backend is deferred to RC2. |
| `/api/agent/daily-sessions/cash-movements` | Not exposed in RC1.8 | Removed production HTTP calls; cash movement contract is deferred to RC2. |
| `/api/admin/daily-sessions/{id}/reconciliation` | Not exposed in RC1.8 | Removed production HTTP call; reconciliation action is deferred to RC2. |
| `/api/admin/daily-sessions/{id}/verify-cash` | Not exposed in RC1.8 | Removed production HTTP call; cash verification action is deferred to RC2. |
| `/api/dashboard/stock-kpis` | Not exposed in RC1.8 | Removed dead KPI call; stock-info projection is deferred. |
| `/api/dashboard/stock-product-analytics` | Not exposed in RC1.8 | Replaced with an empty local projection until a backend contract exists. |
| `/api/dashboard/top-selling` | Current dashboard aggregate and analytics endpoints | Removed unused frontend method. |
| `/api/dashboard/stock-alerts` | Current dashboard stock health endpoint | Removed unused frontend method. |
| `/api/dashboard/revenue-chart` | Current dashboard aggregate/statistics endpoints | Removed unused frontend method. |

## Validation

The endpoint audit now reports no frontend-only calls without matching backend routes. Remaining endpoint audit gaps are backend-only coverage gaps, optional analytics, or Enterprise-only capabilities and are tracked in `RC2_BACKLOG.md`.

Validation commands completed for this alignment:

| Command | Result |
|---|---|
| `npx tsc -p tsconfig.spec.json --noEmit` | PASS |
| `npm run build` | PASS |
| `npm test -- --watch=false --browsers=ChromeHeadless` | 118/118 passing |
| `npm run ci:audit` | PASS |

