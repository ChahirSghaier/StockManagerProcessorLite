# Endpoint Exception Matrix - RC1

## Purpose

This matrix explains the RC1 endpoint audit result and separates real frontend/backend mismatches from intentional backend-only coverage gaps.

**Current RC1.8 result:** 213/238 backend endpoints covered (89%).

There are no remaining frontend-only production calls without a matching backend route after the RC1.8 alignment. The remaining rows are backend endpoints that are not consumed by the RC1 frontend.

## Coverage Overview

| Category | Covered | Total | Percent | Interpretation |
|---|---:|---:|---:|---|
| Core | 178 | 190 | 94% | Production-ready with documented backend-only gaps |
| Optional | 19 | 22 | 86% | Non-blocking analytics and admin enhancements |
| Enterprise | 16 | 26 | 62% | Advanced/Enterprise capabilities intentionally deferred |
| Total | 213 | 238 | 89% | Release acceptable with documented deferrals |

## Frontend-Only Mismatches

| Result | Decision |
|---|---|
| None | All production frontend HTTP calls map to current backend routes or have been removed/deferred locally. |

The detailed old-to-current frontend mapping is recorded in `FRONTEND_API_ALIGNMENT_RC1_8.md`.

## Core Backend-Only Gaps

These endpoints are stable backend capabilities or aliases that are not currently surfaced by the RC1 frontend. They are candidates for RC2 product work, not RC1 blockers.

| Endpoint | Group | Classification | RC2 Action |
|---|---|---|---|
| `POST /api/admin/services/definitions` | Service definitions | Create action not surfaced in RC1 service configuration UI | Decide whether service-definition creation is shipped or admin-seeded only. |
| `GET /api/produits/produit/{productId}` | Products | Product detail alias not consumed | Prefer one canonical product detail route or wire this alias deliberately. |
| `GET /api/produits/categorie/{categorie_id}` | Products | Dedicated category query not consumed | Add a frontend repository method if category-driven product browsing is retained. |
| `GET /api/produits/recent` | Products | Recent-products alias not consumed | Decide whether to retire alias or expose it in activity widgets. |
| `GET /api/agent/factures` | Invoices | Agent invoice listing not surfaced | Add agent invoice screen or classify endpoint as deferred POS scope. |
| `GET /api/factures/achats/by-produit/{produitId}` | Invoices | Purchase invoice lookup not consumed | Add repository method when product purchase history is surfaced. |
| `GET /api/factures/achats/factures-liees` | Invoices | Linked-invoice endpoint not consumed | Add UI entry point if linked purchase/sales traceability is shipped. |
| `GET /api/dashboard/activities/{limit}` | Dashboard | Path-limit alias not consumed | Frontend currently uses query-parameter activity loading; decide whether alias remains. |

## Optional Backend-Only Gaps

These are useful non-blocking improvements and remain outside the RC1 stabilization scope.

| Endpoint | Group | Decision | Target |
|---|---|---|---|
| `GET /api/admin/services/revenue/summary` | Service revenue | Optional analytics dashboard deferred | RC2/1.1 |
| `GET /api/admin/services/revenue/top` | Service revenue | Optional analytics dashboard deferred | RC2/1.1 |
| `GET /api/admin/services/revenue/trend` | Service revenue | Optional analytics dashboard deferred | RC2/1.1 |
| `GET /api/dashboard/einvoice-compliance-health` | Dashboard | E-invoice compliance card deferred | RC2/1.1 |
| `GET /api/dashboard/einvoice-compliance` | Dashboard | E-invoice compliance card deferred | RC2/1.1 |
| `GET /api/admin/dashboard/optimization-settings` | Dashboard optimization | Admin tuning UI deferred | RC2/1.1 |
| `PUT /api/admin/dashboard/optimization-settings` | Dashboard optimization | Admin tuning UI deferred | RC2/1.1 |

## Enterprise Backend-Only Gaps

These endpoints support advanced analytics, causal tracing, and Enterprise-oriented operations. They are intentionally not required for RC1 Lite.

| Endpoint | Group | Decision |
|---|---|---|
| `GET /api/admin/pricing-analytics/summary` | Pricing analytics | Enterprise analytics deferred |
| `GET /api/admin/pricing-analytics/products` | Pricing analytics | Enterprise analytics deferred |
| `GET /api/admin/pricing-analytics/services` | Pricing analytics | Enterprise analytics deferred |
| `GET /api/admin/explain/cross-domain/{entityType}/{entityId}` | Explain | Advanced cross-domain explanation deferred |
| `GET /api/admin/intents/by-kind/{kind}` | Intents | Advanced intent filtering deferred |
| `GET /api/admin/intents/{id}/graph` | Intents | Intent graph visualization deferred |
| `GET /api/admin/intents/correlation/{correlationId}` | Intents | Correlation tracing deferred |
| `GET /api/admin/intents/counts` | Intents | Intent metrics deferred |
| `GET /api/admin/system/health/causal` | System health | Causal subsystem health view deferred |
| `GET /api/admin/system/health/coverage` | System health | Coverage health view deferred |

## Summary

| Classification | Count |
|---|---:|
| Frontend-only mismatch defects | 0 |
| Core backend-only RC2 candidates | 8 |
| Optional backend-only improvements | 7 |
| Enterprise backend-only deferrals | 10 |
| Total backend-only gaps | 25 |

The audit output can now be read as release information rather than an open defect list: RC1 has no stale frontend calls, while backend-only endpoints are explicitly categorized for RC2, optional, or Enterprise planning.
