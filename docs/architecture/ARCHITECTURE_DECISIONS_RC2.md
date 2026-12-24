# Architecture Decisions RC2

This document freezes the architectural decisions required before RC2 implementation begins.

## ADR-000 — Architecture Freeze Rule

Status: Accepted

Context:
The previous risk was not only implementation speed, but uncontrolled structural drift. The project must preserve its architecture constitution across every migration step.

Decision:
Any change impacting one of the following must create or update an ADR before implementation:
- entity ownership
- service responsibility
- API contract
- domain boundary
- persistence strategy
- DTO family
- cross-domain integration model

Rule:
- If a canonical responsibility already exists, extend it through the approved boundary.
- If no canonical responsibility exists, architecture change must be documented first.
- Migration is performed only after the decision is frozen.

Consequences:
- Structural changes become deliberate and reviewable.
- RC2 migration remains stable and governable.
- Technical debt from opportunistic refactors is reduced.

## ADR-001 — Stock Ledger Pattern

Status: Accepted

Context:
The Stock domain requires an immutable audit trail and a rebuildable projection. The previous Event Sourcing wording was too strong for the SMP Lite requirements.

Decision:
Use the Stock Ledger Pattern:
- StockMovement is the immutable business journal.
- StockBalance is a rebuildable projection.
- The ledger is the source of truth for quantity changes.

Consequences:
- Clearer than full Event Sourcing.
- Easier to implement in SMP Lite.
- Preserves traceability and rebuildability.

## ADR-002 — Service boundaries and façade pattern

Status: Accepted

Context:
A single workflow service can grow into a God Service.

Decision:
Use a façade layer for the API and separate domain services for business responsibilities.

Canonical split:
- StockWorkflowFacade: API-only boundary
- StockCommandService: stock command entry point
- StockTransferService: transfer workflows
- StockAdjustmentService: stock corrections and delta handling
- StockQueryService: read and projection operations

Consequences:
- Better testability
- Lower risk of 2000-line service classes
- Clear ownership for each workflow

## ADR-003 — Repository strategy

Status: Accepted

Context:
A full elimination of repository interfaces is too rigid for future multi-persistence scenarios.

Decision:
Use direct JPA repositories by default, but keep repository interfaces only when abstraction is justified.

Rule:
- No unnecessary repository abstraction.

Consequences:
- Keeps SMP Lite simple.
- Preserves a migration path for SMP Pro.

## ADR-004 — Domain events

Status: Accepted

Context:
Cross-domain dependencies are currently too direct and fragile.

Decision:
Introduce lightweight internal domain events using Spring Events.

Examples:
- SaleCompletedEvent
- StockChangedEvent
- PaymentReceivedEvent

Consequences:
- More decoupled integration between domains.
- Better support for dashboard, intent, and stock listeners.
- Cleaner event-driven orchestration without microservices.

## ADR-005 — DTO conventions

Status: Accepted

Context:
The previous DTO reduction target was too aggressive for business expressiveness.

Decision:
Use intent-focused DTO families, but keep 18-20 Stock DTOs as a practical target.

Examples:
- StockEntryCommand
- StockExitCommand
- StockTransferCommand
- StockMovementResponse
- StockBalanceResponse
- StockHistoryResponse
- StockSummary

Consequences:
- Better semantic clarity
- Limited API shape proliferation
- Cleaner API contract maintenance

## ADR-006 — Facture to Invoice migration

Status: Accepted

Context:
The invoice domain should converge on a single canonical model.

Decision:
Keep InvoiceJpa as the canonical model while preserving FactureJpa as a deprecated compatibility layer for one release cycle.

Migration policy:
1. All new development uses InvoiceJpa.
2. All old FactureJpa consumers are migrated gradually.
3. FactureJpa remains deprecated during migration and historical validation.
4. Final removal happens after a stable release window.

Consequences:
- Safer migration
- Lower risk for historical reporting and SQLite compatibility
- Cleaner long-term model

## Decision summary

Before implementation, the team should approve these ADRs collectively.
Once approved, RC2 implementation can begin without re-opening the architectural model.
