# SMP Lite RC2 Backlog

This backlog is planning only. No RC2 implementation is included in RC1 closure.

The functional completion roadmap and workflow Happy Paths are maintained in `RC2_FUNCTIONAL_COMPLETION_PLAN.md`. This backlog tracks the concrete deferred items that feed that plan.

## Functional Completion

- RC2.1 Catalogue and Products:
  - keep product/category workflows stable,
  - verify every contextual product action opens a real workflow,
  - complete or hide any remaining incomplete catalogue action.
- RC2.2 Stock:
  - complete entry, exit, initialization, transfer, inventory, reservations, and movement detail flows,
  - verify stock balance and movement history after each stock-changing action.
- RC2.3 Purchasing and Suppliers:
  - complete supplier edit/delete/search/detail,
  - complete purchase order lifecycle, receiving, and purchase traceability where retained.
- RC2.4 POS, Sales, and Cash:
  - complete cash movement, verification, reconciliation, close, receipt, and session audit.
- RC2.5 Services:
  - decide service-definition creation versus admin-seeded-only,
  - complete service execution lifecycle and invoice linkage.
- RC2.6 Dashboard and Reports:
  - ensure visible cards/charts/reports are backed by current data,
  - hide optional analytics that are not shipped in Lite.
- RC2.7 Settings and Operations:
  - complete company, users, license, backup/restore, offline settings, and hardware configuration states.

## Core

- Decide whether alternate backend aliases should be surfaced or retired:
  - `GET /api/produits/produit/{productId}`
  - `GET /api/produits/categorie/{categorie_id}`
  - `GET /api/produits/recent`
  - `GET /api/dashboard/activities/{limit}`
- Decide whether `POST /api/admin/services/definitions` is part of the shipped service-definition workflow or remains admin-seeded.
- Decide whether `GET /api/agent/factures` needs an agent invoice view or should remain outside SMP Lite RC2.
- Surface purchase traceability if required:
  - `GET /api/factures/achats/by-produit/{produitId}`
  - `GET /api/factures/achats/factures-liees`
- Complete the production contract for POS cash movement and cash reconciliation before re-enabling UI actions.
- Define the final hardware printing contract if thermal printer support is required in core.
- Review sales-only versus purchase-invoice endpoints and remove or surface intentionally supported flows.

## Optional

- Service revenue dashboard:
  - `GET /api/admin/services/revenue/summary`
  - `GET /api/admin/services/revenue/top`
  - `GET /api/admin/services/revenue/trend`
- Dashboard optimization settings UI.
- E-invoice compliance dashboard cards.
- Stock analytics projection for the stock-info analytics panel.
- Tune desktop health severity for low disk space warnings.

## Enterprise

- Pricing analytics summary, product, and service views.
- Cross-domain explain view.
- Intent graph, correlation, kind filtering, and counts views.
- Causal system health and coverage screens.
- Advanced causal graph navigation and trace workflows.

## Audit Improvements

- Split endpoint audit into `frontend-only defects`, `backend-only coverage`, and `intentional deferrals`.
- Add stable exception files for Enterprise-only and optional endpoints.
- Improve DTO audit classification for projection models and nested DTO aliases.
- Add CI artifact output for audit summaries so release reports do not rely on console logs.
- Add a dedicated SQLite migration smoke stage for fresh, legacy, partial, and current databases.
