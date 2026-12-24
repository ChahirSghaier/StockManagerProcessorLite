# Canonical Architecture RC2

Status: APPROVED WITH ARCHITECTURAL ADJUSTMENTS

Purpose:
This document is the architecture constitution for RC2. It defines the canonical ownership of business responsibilities, persistence, DTOs, and integration boundaries. It is intentionally normative: new code must align to it, and new layers must be justified before they are introduced.

## 1. Architectural principles

1. Single source of truth per responsibility.
2. One canonical owner for each business capability.
3. No unnecessary abstraction layer.
4. DTOs must reflect API intent, not internal implementation details.
5. Dashboard must remain read-only and aggregation-oriented.
6. Internal decoupling must use domain events, not direct cross-domain service calls.

## 2. Canonical bounded contexts

### 2.1 Product
- Canonical model: Product
- Canonical lifecycle service: ProductLifecycleService
- Repository: JpaProductRepository
- Persistence: SQLite via Spring Data JPA

### 2.2 Stock
- Canonical immutable journal: StockMovement
- Canonical projection: StockBalance
- Canonical application service: StockCommandService
- Canonical transfer service: StockTransferService
- Canonical adjustment service: StockAdjustmentService
- Canonical query service: StockQueryService
- Canonical facade: StockWorkflowFacade (API-only boundary)

### 2.3 Invoice
- Canonical model: InvoiceJpa
- Canonical command service: InvoiceCommandService
- Canonical query service: InvoiceQueryService
- Canonical calculation service: InvoiceCalculationService
- Canonical payment service: InvoicePaymentService
- Canonical return service: InvoiceReturnService

### 2.4 POS
- Canonical model: PosCashSession / PosCashRegister / PosCashConfiguration
- Owns sessions, register state, and configuration
- Does not own invoice business rules
- May emit events to downstream domains, but must not become a hidden dependency of invoice logic

### 2.5 Dashboard
- Canonical read-only façade: DashboardQueryService
- Delegates to domain query services
- No business mutation logic
- No business state ownership

### 2.6 Intent / Causal
- Canonical event journal: IntentLogJpa
- Canonical causal graph: CausalEdgeJpa
- Canonical query service: CausalQueryService
- Canonical emitter: CausalEdgeEmitter
- Canonical engine: IntentArbitrationEngine

## 3. Stock Ledger Pattern (replaces Event Sourcing wording)

The Stock domain uses a Stock Ledger Pattern rather than full Event Sourcing.

Architecture:

Command
  ↓
StockWorkflowFacade (API boundary only)
  ↓
StockCommandService
  ↓
StockMovement Ledger (immutable business journal)
  ↓
StockBalance Projection (rebuildable read model)

### Rationale
- The system needs an immutable journal of stock changes for traceability.
- The system also needs a rebuildable current-state projection.
- This is sufficient for SMP Lite without requiring the full Event Sourcing operational model.

### Constraints
- StockMovement is the source of truth for all quantity-changing operations.
- StockBalance is a projection and may be rebuilt from the ledger.
- Do not write business logic directly to StockBalance outside the projection update path.

## 4. Service ownership model

### 4.1 Application and domain service split

Controller
  ↓
StockWorkflowFacade
  ↓
StockCommandService
StockTransferService
StockAdjustmentService
  ↓
StockQueryService

This prevents a single workflow service from becoming a God Service over time.

### 4.2 Canonical service list

Stock domain:
- StockCommandService
- StockTransferService
- StockAdjustmentService
- StockQueryService

Invoice domain:
- InvoiceCommandService
- InvoiceQueryService
- InvoiceCalculationService
- InvoicePaymentService
- InvoiceReturnService

Dashboard:
- DashboardQueryService

Intent/Causal:
- CausalQueryService
- IntentArbitrationEngine
- CausalEdgeEmitter

## 5. Repository strategy

The rule is:
- Prefer direct Spring Data repository usage when a single JPA implementation is enough.
- Introduce repository interfaces only when there is a real polymorphism or design need.

Canonical rule:
- No unnecessary repository abstraction.

Examples:
- Keep direct use of JpaStockMovementRepository for SMP Lite.
- If SMP Pro later requires multiple persistence backends, introduce a domain repository interface at that time.

## 6. DTO strategy

The previous density target of 12 DTOs for Stock is too aggressive. The target is adjusted to 18-20 DTOs.

### Recommended DTO families

Command DTOs:
- StockEntryCommand
- StockExitCommand
- StockTransferCommand
- StockInitializeCommand

Response DTOs:
- StockMovementResponse
- StockBalanceResponse
- StockHistoryResponse
- StockInitializeResponse

Summary / projection DTOs:
- StockSummary
- ProductSummary
- ProductDetail
- StockHealthReport

This keeps intent-focused DTOs without collapsing all API shapes into a single over-generalized object.

## 7. Facture to Invoice migration strategy

### Decision
The canonical invoice model is InvoiceJpa.

### Migration rule
- FactureJpa remains temporarily present during one release cycle.
- Mark it as deprecated.
- Route all new writes and reads through InvoiceJpa.
- Keep a compatibility adapter or translator while historical data and reports are validated.

### Migration policy
1. New development uses InvoiceJpa only.
2. Existing FactureJpa consumers are moved to the InvoiceJpa path.
3. FactureJpa is kept as a deprecated compatibility layer during migration.
4. Final removal only occurs after one release of stable validation and data parity.

## 8. Dashboard architecture

Dashboard is canonical only as a read model layer.

The dashboard must:
- aggregate read-only projections,
- compose domain query services,
- never own business mutations,
- never be the source of truth for stock, invoice, or intent state.

Canonical service boundary:
- DashboardQueryService
  - delegates to StockQueryService
  - delegates to SalesQueryService
  - delegates to FinancialQueryService

## 9. Internal domain events

The architecture should include lightweight internal domain events using Spring Events.

Examples:
- SaleCompletedEvent
- StockChangedEvent
- PaymentReceivedEvent

### Pattern
Service
  ↓
publish event
  ↓
listeners:
  - StockMovementListener
  - DashboardListener
  - IntentLogger

### Benefit
This removes direct dependency chains such as invoice → stock → dashboard, and replaces them with explicit, decoupled event flow.

## 10. Canonical decision matrix

| Concern | Canonical owner | Decision |
|---|---|---|
| Stock ledger | StockMovement | Keep |
| Stock projection | StockBalance | Keep as rebuildable projection |
| Stock command workflow | StockCommandService | Keep |
| Stock transfer workflow | StockTransferService | Keep |
| Stock adjustment workflow | StockAdjustmentService | Keep |
| Stock API boundary | StockWorkflowFacade | Keep as façade only |
| Invoice write path | InvoiceCommandService | Keep |
| Invoice read path | InvoiceQueryService | Keep |
| Dashboard composition | DashboardQueryService | Keep |
| Audit trail | IntentLogJpa | Keep |
| Causal graph | CausalEdgeJpa | Keep |
| Repository abstraction | No unnecessary abstraction | Keep rule |
| Facture migration | FactureJpa → InvoiceJpa | Keep compatibility window |
| Internal decoupling | Spring domain events | Add |

## 11. Architecture freeze before implementation

The implementation must not begin before the following ADR set is frozen:

- ADR-001: Stock Ledger Pattern
- ADR-002: Service boundaries and façade pattern
- ADR-003: Repository strategy
- ADR-004: Domain events
- ADR-005: DTO conventions
- ADR-006: Facture → Invoice migration

This is the required pre-implementation freeze step.

## 12. Implementation guardrails

1. No new business class may be created without explicit ownership in this document.
2. No new service may be introduced unless it owns one clear responsibility.
3. No new repository abstraction may be introduced unless multiple persistence implementations are truly required.
4. No new DTO family may be introduced unless it serves a distinct API intent.
5. No new cross-domain call may bypass the internal event model without a documented reason.

## 13. Final approval status

Status: APPROVED WITH ARCHITECTURAL ADJUSTMENTS

Required before code implementation:
- Replace the Event Sourcing wording with Stock Ledger Pattern.
- Split StockWorkflowService into façade + domain services.
- Add Domain Events.
- Clarify repository abstraction rule.
- Freeze Facture → Invoice migration strategy.
