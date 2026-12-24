# RC2 Migration Status

Status: Stock RC2 command contract FROZEN; final functional freeze remains pending only for the real Spring rollback proof.

## Current slice

| Domain | Slice | Status | Notes |
|---|---|---|---|
| Stock | Entry | IMPLEMENTED_PENDING_VALIDATION | Controller routes entry through the RC2 boundary; transaction and post-commit event guardrails are now in place |
| Stock | Exit | IMPLEMENTED_PENDING_VALIDATION | Controller routes exit through the RC2 boundary; availability policy and negative ledger flow are now implemented |
| Stock | Transfer | IMPLEMENTED_PENDING_VALIDATION | Source/destination policy and dual-movement atomic flow are now wired under the RC2 discipline |
| Stock | Adjustment | IMPLEMENTED_PENDING_VALIDATION | Adjustment now follows the RC2 command boundary with a dedicated policy and atomic ledger update |
| Invoice | Create | TODO | Not started |
| POS | Session | TODO | Not started |

## Current implementation rule

Each slice creates the new boundary and migrates only one workflow execution path, without deleting legacy classes.

## RC2 Stock Entry boundary

Created packages:
- `domain.stock.application`
- `domain.stock.domain`
- `domain.stock.dto`
- `domain.stock.migration`
- `events.stock`

Created classes:
- `StockWorkflowFacade`
- `StockCommandService`
- `StockQueryService`
- `StockMovement`
- `StockBalance`
- `StockEntryPolicy`
- `StockEntryRequest`
- `StockEntryResponse`
- `StockChangedEvent`
- `StockChangedEventListener`
- `LegacyStockAdapter`

## Current implementation details

The entry workflow now uses the RC2 boundary path:

Controller
  ↓
StockWorkflowFacade
  ↓
StockCommandService
  ↓
StockMovementJpa ledger write
  ↓
StockBalanceJpa projection update
  ↓
StockChangedEvent publication

The transfer workflow now uses the same RC2 boundary path, performing a single atomic transaction with two ledger writes:

Controller
  ↓
StockWorkflowFacade
  ↓
StockCommandService
  ↓
TRANSFER_OUT movement
  ↓
TRANSFER_IN movement
  ↓
source + destination balance projection update
  ↓
StockChangedEvent publication

Validation guardrails in this slice:
- `StockCommandService.entry()` remains transactional to protect ledger/projection consistency.
- `StockChangedEventListener` is configured with `@TransactionalEventListener(phase = AFTER_COMMIT)` to avoid consuming events before the transaction is durable.
- Business-error coverage now includes the non-existent product path with no side effects.
- Transfer-specific validation now covers source availability and source/destination location rules.

## Stock RC2 Functional Freeze

The Stock command model is now considered frozen at the domain boundary level:

- Entry
- Exit
- Transfer
- Adjustment

The command family is closed to new mutation types until Invoice/POS migration consumes this stable capability.

## Stock Domain RC2

Status: COMMAND_CONTRACT_FROZEN

Completed:
- [x] Entry
- [x] Exit
- [x] Transfer
- [x] Adjustment
- [x] Command API
- [x] Event model
- [x] Transaction boundaries declared
- [x] Controller-to-facade architectural guard added

Next consumer:
- Invoice / POS migration

Compatibility note:
- The legacy workflow service remains behind the façade for the pre-existing initialize/history compatibility surface and is not injected into controllers.

## Slice Completion Criteria

### Stock Entry

Implemented:
- [x] Controller routing migrated
- [x] RC2 facade active
- [x] Ledger creation
- [x] Balance projection
- [x] Domain event
- [x] Transaction boundary
- [x] Error handling

### Stock Exit

Implemented:
- [x] Controller routing migrated
- [x] RC2 facade active
- [x] Negative ledger movement
- [x] Balance projection update
- [x] Availability policy
- [x] Domain event

### Stock Transfer

Implemented:
- [x] Controller routing migrated
- [x] RC2 facade active
- [x] Two atomic ledger movements
- [x] Source + destination balance updates
- [x] Transfer policy
- [x] Domain event

### Stock Adjustment

Implemented:
- [x] RC2 command boundary added
- [x] Adjustment policy added
- [x] ADJUSTMENT_IN / ADJUSTMENT_OUT movement support
- [x] Projection update
- [x] Domain event

Known limitations:
- A Spring-backed transfer rollback integration test is still required before declaring the functional freeze complete.

Ready for:
- Invoice/POS migration design against the frozen command contract
- Full functional freeze after the isolated Stock test path can compile and execute

## Known issue

The previously blocking legacy Invoice test compilation mismatches were isolated and corrected in the Invoice test recovery task. Full-suite runtime validation remains a separate concern.

Affected known tests:
- `AgentFactureServiceTest`
- `FactureServiceTest`
- `FactureSaleStockFlowIntegrationTest`

Impact:
- Stock command regression tests now compile and execute successfully.
- Spring transaction rollback behavior still requires an integration-level proof.

## Guardrails

- No existing business class is deleted in this slice.
- No legacy service is directly called from the new boundary.
- All migration work is performed by vertical slice, one workflow at a time.
