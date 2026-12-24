# RC2 Dependency Graph

Status: Pre-migration planning

Purpose:
This document is the execution bridge between the architectural freeze and the first RC2 migration commit. It provides a controlled dependency map so that the migration can happen by vertical slice instead of by opportunistic refactor.

## 1. Migration rule

Any migration must respect the following sequence:

1. Identify the current controller entry point.
2. Identify the current service and repository chain.
3. Determine the canonical target service owner.
4. Create the target boundary class first.
5. Add an adapter or compatibility shim if the old path must remain temporarily.
6. Migrate one use-case slice at a time.
7. Remove the old dependency only after the slice is green.

## 2. Dependency map template

For each call path, the migration must record:

Controller
  ↓
Current service
  ↓
Repository / persistence
  ↓
DTO / request / response
  ↓
Entity / projection

## 3. Canonical target boundary for RC2

### Stock domain

Controller
  ↓
StockWorkflowFacade
  ↓
StockCommandService
  ├─ initializeStock()
  ├─ receiveStock()
  └─ issueStock()

StockTransferService
  └─ transfer()

StockAdjustmentService
  └─ adjust()

StockQueryService
  ├─ history()
  ├─ balance()
  └─ search()

### Invoice domain

Controller
  ↓
InvoiceCommandService
  ├─ createInvoice()
  ├─ updateInvoice()
  └─ closeInvoice()

InvoiceQueryService
  ├─ getInvoice()
  ├─ listInvoices()
  └─ getSummary()

## 4. Current-to-target mapping

### 4.1 Stock

| Current component | Used by | Canonical destination | Action |
|---|---|---|---|
| StockCommandService | StockController / RC2 endpoints | StockCommandService | KEEP |
| StockTransferService | Transfer workflow | StockTransferService | KEEP |
| StockAdjustmentService | Adjustment and corrections | StockAdjustmentService | KEEP |
| StockWorkflowService | Facade-like workflow orchestration | StockWorkflowFacade | MOVE |
| StockBalanceService | Query / projections | StockQueryService | MERGE |
| StockBalanceRepository | Read projection layer | JpaStockBalanceRepository | MOVE |
| StockWriteService | Legacy write path | StockCommandService | MERGE |
| StockMovementService | Movement creation | StockCommandService | MERGE |
| StockHistoryService | Query layer | StockQueryService | MERGE |
| StockUtilityService | formatting, calculations | StockAdjustmentService / StockQueryService | MOVE |

### 4.2 Invoice / POS

| Current component | Used by | Canonical destination | Action |
|---|---|---|---|
| FactureService | Invoice controller | InvoiceCommandService / InvoiceQueryService | MERGE |
| InvoiceCommandService | Invoice write operations | InvoiceCommandService | KEEP |
| InvoiceQueryService | Invoice read operations | InvoiceQueryService | KEEP |
| InvoiceWriteService | Legacy write path | InvoiceCommandService | MERGE |
| InvoiceNumberingService | Invoice creation | InvoiceCommandService | MOVE |
| PosCashSessionService | POS session workflow | PosCashSessionService | KEEP |
| PosCashRegisterService | POS session state | PosCashRegisterService | KEEP |
| PosCashConfigurationService | POS configuration | PosCashConfigurationService | KEEP |

### 4.3 Dashboard

| Current component | Used by | Canonical destination | Action |
|---|---|---|---|
| DashboardService | UI dashboard surface | DashboardQueryService | KEEP |
| DashboardAggregateService | Dashboard composition | DashboardQueryService | MERGE |
| DashboardChartsService | Dashboard rendering | DashboardQueryService | MERGE |
| DashboardFinancialService | Finance panel | FinancialQueryService | MOVE |
| DashboardComplianceService | Compliance panel | ComplianceQueryService | MOVE |
| DashboardStockQueryService | Stock metrics | StockQueryService | MERGE |
| DashboardStockHealthService | Health metrics | StockQueryService | MERGE |
| DashboardActivityQueryService | Activity metrics | ActivityQueryService | MOVE |

### 4.4 Intent / Causal

| Current component | Used by | Canonical destination | Action |
|---|---|---|---|
| IntentLogService | Audit trail | IntentLogService | KEEP |
| CausalEdgeEmitter | Causal graph | CausalEdgeEmitter | KEEP |
| CausalQueryService | Graph queries | CausalQueryService | KEEP |
| IntentCoverageService | Audit coverage | CausalQueryService | MERGE |
| IntentGraphService | Graph visualization | CausalQueryService | MERGE |
| CausalDiffService | Diff view | CausalQueryService | MERGE |
| IntentArbitrationEngine | Decision support | IntentArbitrationEngine | KEEP |

## 5. Vertical slice migration plan

### Slice 1 — Stock entry

Current shape:
Controller
  ↓
StockController
  ↓
StockCommandService
  ↓
Repository
  ↓
Entity

Target shape:
Controller
  ↓
StockWorkflowFacade
  ↓
StockCommandService
  ↓
StockMovement ledger
  ↓
StockBalance projection

Required tests:
- API contract test
- service unit test
- JPA integration test

### Slice 2 — Stock exit

Same boundary pattern as entry.
Only the command method changes.

### Slice 3 — Stock transfer

Controller
  ↓
StockWorkflowFacade
  ↓
StockTransferService
  ↓
StockMovement ledger
  ↓
StockBalance projection

### Slice 4 — Stock adjustment

Controller
  ↓
StockWorkflowFacade
  ↓
StockAdjustmentService
  ↓
StockMovement ledger
  ↓
StockBalance projection

### Slice 5 — Invoice create / read

Controller
  ↓
InvoiceCommandService
InvoiceQueryService
  ↓
InvoiceJpa

No direct cross-domain business mutation from invoice to dashboard or stock should be hard-coded.

## 6. Dependency ownership rules

### Rule A — controller ownership
Controllers only route to the canonical boundary for the domain.
They must not directly own business logic.

### Rule B — service ownership
A service owns exactly one responsibility.
If a service begins to own multiple unrelated workflow lifecycles, it must be split or wrapped in a façade.

### Rule C — repository ownership
Repositories persist data only.
They must not contain business orchestration logic.

### Rule D — event ownership
Domain events are internal coordination mechanisms only.
They do not replace business commands.

## 7. Safe migration sequence

1. Create the RC2 boundary classes in the new package tree.
2. Add a compatibility adapter around the old service flow.
3. Route one controller slice to the new boundary.
4. Run tests for that slice.
5. Only then remove the old direct dependency path.
6. Repeat for the next slice.

## 8. Recommended initial boundary classes to create first

### stock/application
- StockWorkflowFacade
- StockCommandService
- StockTransferService
- StockAdjustmentService
- StockQueryService

### invoice/application
- InvoiceCommandService
- InvoiceQueryService

## 9. Architecture health metrics

Success is no longer measured by raw class deletion count alone. The project should be evaluated with these metrics:

### Service health
- Services have one explicit responsibility.
- No service owns multiple unrelated workflows.
- No circular dependencies.

### Coupling health
- Controllers depend on boundaries, not implementation details.
- Domain layers do not call dashboard logic directly.
- Internal cross-domain behavior is expressed through domain events.

### API health
- RC2 contracts remain stable.
- Each endpoint maps to a single canonical service path.

### Test health
- Critical workflow slices have endpoint, service, and persistence tests.

### Documentation health
- Every major structural decision has a corresponding ADR.

## 10. Migration guardrails

- Do not create a new service just because it is faster to code.
- If a responsibility already exists canonically, extend it.
- If the responsibility does not exist, create an ADR before introducing the new class.
- Use adapters during migration, not permanent parallel abstractions.
