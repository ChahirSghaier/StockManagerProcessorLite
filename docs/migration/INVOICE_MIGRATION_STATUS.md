# Invoice Migration Status

Status: COMMIT_4_STOCK_BOUNDARY_ADAPTER / COMPLETED

## Scope

This document isolates the Invoice/Facture migration from the frozen Stock RC2
domain. No Stock production contract is changed by this phase.

## Current ownership map

| Concern | Current implementation | Status |
|---|---|---|
| HTTP API | `FactureController` at `/api/factures` | Creation path wired to RC2 façade; remaining paths legacy |
| Agent HTTP API | `AgentFactureController` | Legacy boundary |
| Command orchestration | `InvoiceCommandService.create()` | RC2 creation owner; legacy method retained for compatibility |
| Query orchestration | `InvoiceQueryService` | Transitional application service |
| Legacy business representation | `entities.facture.Facture` | Compatibility model |
| Target business representation | `domain.invoice.Invoice` | Not created yet; deferred beyond Commit 1 |
| Persistence model | `domain.entity.InvoiceJpa` | Current JPA persistence target |
| Persistence repository | `JpaInvoiceRepository` | Current JPA repository |
| Legacy repository port | `FactureRepository` | Compatibility port |
| Compatibility adapter | `JpaFactureRepository` | Transitional adapter |
| Related persistence | `InvoiceLineJpa`, `InvoicePaymentJpa`, `InvoiceReturnJpa` | Current JPA persistence |
| Public DTO family | `dto.facture.*` | Existing API contract |
| RC2 boundary | `domain.invoice.application.InvoiceWorkflowFacade` | Creation path wired; other paths unchanged |
| Stock consumer port | `domain.invoice.integration.stock.InvoiceStockPort` | Created; legacy translation remains behind adapter |
| Stock consumer adapter | `domain.invoice.integration.stock.InvoiceStockAdapter` | Created; delegates current impact calculation |

## Current runtime path

### Main Facture API

```text
FactureController
    ↓
InvoiceWorkflowFacade (creation)
    ↓
InvoiceCommandService.create()
    ↓
FactureRepository
    ↓
JpaFactureRepository
    ↓
InvoiceWriteService / JpaInvoiceRepository
    ↓
InvoiceJpa + related JPA entities
```

The runtime path is therefore already persistence-oriented, but the application
boundary still exposes the legacy `Facture` model and repository port.

### Stock integration

Invoice currently reaches stock through `StockImpactCalculator`, which delegates
to the legacy `IStockService` delta API. This is an explicit migration seam and
must be replaced by an adapter to the frozen `StockWorkflowFacade` before the
Invoice slice is declared complete.

```text
InvoiceCommandService
    ↓
StockImpactCalculator
    ↓
IStockService (legacy stock port)
```

The Stock RC2 boundary itself remains unchanged.

## Duplication assessment

`Facture` and `InvoiceJpa` are not currently two independent database owners:
`JpaFactureRepository` maps between them and persists through `InvoiceJpa`.
However, they are competing application/domain representations of the same
capability:

- `Facture` owns business behavior and legacy-compatible fields.
- `InvoiceJpa` owns persistence state and database mapping.
- `FactureResponse` is still shaped around the legacy naming.

The target architecture should preserve a deliberate domain-to-persistence
mapping, but remove direct legacy ownership from the new Invoice boundary.

## Target RC2 boundary

```text
FactureController
    ↓
InvoiceWorkflowFacade
    ↓
InvoiceCommandService / InvoiceQueryService
    ↓
Invoice domain model + policies
    ↓
InvoiceJpaRepository
    ↓
InvoiceJpa
```

The existing `/api/factures` contract remains stable during migration. A new
HTTP route or broad DTO rename is not part of the first Invoice slice.

## Migration sequence

1. Freeze and test the existing `/api/factures` contract.
2. Introduce `domain.invoice.application.InvoiceWorkflowFacade`. **Done.**
3. Move one command path behind the façade, starting with invoice creation.
   **Done.**
4. Introduce an explicit compatibility adapter for legacy callers. The legacy
   `FactureService.creerEtTraiterFacture` relay is now deprecated.
5. Replace Invoice stock calls with a Stock RC2 consumer adapter. **Port and
   adapter seam created; legacy delegate replacement is completed.**
6. Migrate query paths separately from command paths.
7. Deprecate `FactureService` only after controller and internal callers no longer
   depend on it directly.
8. Remove compatibility code only after POS and remaining Invoice consumers are
   migrated.

## Guardrails

- Do not modify Stock RC2 production contracts during Invoice migration.
- Do not delete `Facture`, `FactureService`, or `FactureRepository` during the
  first Invoice slice.
- Do not create a second persistence table for the same invoice data.
- Do not make controllers call `InvoiceCommandService` directly; use the façade.
- Do not let new Invoice code depend directly on `IStockService`.
- Preserve the public `/api/factures` request and response contract until a
  separately approved API decision changes it.

## Known blockers and risks

- Legacy tests previously instantiated obsolete service constructors; their
  compilation recovery is tracked separately.
- `FactureResponse` does not expose every legacy `Facture` field, so response
  mapping must remain explicit.
- `InvoiceJpa.dateEmission` uses `LocalDateTime`, while `Facture.dateEmission`
  uses `LocalDate`; this conversion must remain in the mapper boundary.
- Stock impact currently uses batch deltas and must be translated to the frozen
  Stock command semantics without changing Stock itself.

## Exit criteria for the first Invoice slice

- [x] Invoice API contract test baseline is green for the rewired creation path.
- [x] `InvoiceWorkflowFacade` owns the selected creation path.
- [x] `InvoiceCommandService.create()` is the named RC2 creation use case.
- [x] `InvoiceCommandService` depends on `InvoiceStockPort`, not the legacy
      stock service or calculator.
- [ ] Controller has no direct dependency on `FactureService` for all endpoints
      (remaining paths are intentionally deferred).
- [ ] Legacy compatibility remains available through one explicit adapter.
- [ ] Invoice creation writes only through the existing `InvoiceJpa` persistence
      model.
- [ ] Stock consumption crosses an adapter boundary and does not modify Stock
      RC2 code.
- [ ] Command and query responsibilities remain separate.

## Commit 1 validation

- `FactureController` creation now calls `InvoiceWorkflowFacade`.
- The existing `/api/factures` request and response contract is unchanged.
- The remaining controller operations still use `FactureService` intentionally;
  their migration is outside this slice.
- `FactureControllerHttpTest`: 29 tests passed.

## Commit 2 validation

- `InvoiceCommandService.create()` is now the explicit RC2 creation use case.
- `InvoiceWorkflowFacade.create()` delegates only to that use case.
- `FactureService.creerEtTraiterFacture(...)` remains as a deprecated
  compatibility relay and is not used by the creation controller path.
- Production packaging passes.
- `FactureControllerHttpTest`: 29 tests passed.

## Commit 3 validation

- Added `InvoiceStockPort` as the Invoice-owned integration boundary.
- Added `InvoiceStockAdapter` as the compatibility implementation.
- `InvoiceCommandService` no longer depends directly on `StockImpactCalculator`
  or `IStockService`.
- The adapter now translates invoice deltas to Stock RC2 commands and delegates exclusively to StockWorkflowFacade.entry()/exit(). This is implemented in Commit 4.
- Added an architecture guard preventing the direct legacy dependencies from
  returning to `InvoiceCommandService`.

## Commit 4 — Invoice → Stock RC2 Adapter (COMPLETED)

Commit 4 replaces the legacy delta translation and makes `InvoiceStockAdapter`
the single translator between the Invoice bounded context and Stock RC2.

Responsibilities implemented:

- Translate invoice business events into StockEntryRequest and StockExitRequest.
- Aggregate identical product/location/unit lines before invoking the facade.
- Invoke StockWorkflowFacade.entry(...) and StockWorkflowFacade.exit(...).
- Use invoiceId as the operation reference (idempotency key).
- Execute synchronously inside the invoice transaction and propagate exceptions
  so that invoice persistence rolls back on stock failures.

Behavioral notes:

- Sale invoices (TypeFacture.VENTE) produce stock EXIT operations.
- Purchase invoices (TypeFacture.ACHAT) produce stock ENTRY operations.
- On update, the adapter computes per-(product,location,unit) deltas and
  issues entry/exit commands according to the invoice type and delta sign.
- Cancellation reverses the previously applied movement (sale -> entry,
  purchase -> exit) and uses the same invoiceId as reference to preserve
  idempotency.

Tests added:

- Unit tests for creation (sale/purchase), cancellation, aggregation and
  empty invoice cases.
- Spring integration test proving transactional rollback when StockWorkflowFacade
  throws an exception during entry/exit.

Remaining migration commits:

- Commit 5: Fine-grained mapping rules for unit conversions and idempotency
  enforcement on the Stock side (if needed). Add batch/optimised pathways
  for large invoices.
- Commit 6: Migrate return processing and agent flows behind the Invoice RC2
  facade.
- Commit 7: Remove or further deprecate legacy FactureService after consumer
  migration.
