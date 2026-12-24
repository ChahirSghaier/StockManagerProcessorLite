# MyStocky Architecture

## 1. Overall Architecture

The system is organized as a **modular monolith** with bounded contexts communicating through public interfaces. Each context owns its domain model, persistence, and invariants.

```
Core Product
    ↓
Pricing
    ↓
Inventory      ← this document covers this context
    ↓
Sales
    ↓
CRM
    ↓
Analytics
```

**Rules:**
1. Functional domains never depend on each other directly — communication only through public models or exposed services.
2. Each context knows only its own public API. Internal implementation (JPA entities, parsers, converters) is private.
3. Pricing never modifies stock. Inventory never calculates prices.

---

## 2. Inventory Bounded Context

The Inventory domain manages all stock-related operations. It is extracted from the legacy monolithic `services/produit/` layer and now spans **90+ files** across domain, event, API, ACL, application, and internal packages.

### Package Structure

```
inventory/
├── api/              # Public interfaces for other contexts
│   ├── InventoryCommandService.java
│   ├── InventoryQueryService.java
│   └── dto/
├── domain/           # Pure domain model — no JPA, no Spring
│   ├── Warehouse.java              # domain wrapper over StockLocationJpa
│   ├── StockItem.java              # derived read model
│   ├── StockMovement.java          # immutable event
│   ├── session/                    # InventorySession aggregate
│   │   ├── InventorySession.java
│   │   ├── InventorySessionLine.java
│   │   ├── InventorySessionId.java
│   │   ├── InventorySessionLineId.java
│   │   ├── InventorySessionStatus.java
│   │   ├── InventorySessionLineStatus.java
│   │   └── events/                 # 4 event records
│   ├── reservation/                # Reservation aggregate
│   │   ├── Reservation.java
│   │   ├── ReservationId.java
│   │   ├── ReservationStatus.java
│   │   ├── ReservationPolicy.java
│   │   └── events/                 # 4 event records
│   └── events/                     # cross-cutting events
├── acl/             # Anti-corruption layer to legacy code
│   ├── StockLegacyGateway.java
│   ├── StockLegacyGatewayImpl.java
│   ├── StockToInventoryMapper.java
│   └── InventoryToStockMapper.java
├── application/     # Application service (orchestration)
│   └── InventoryApplicationService.java
├── internal/        # Internal implementation
│   ├── StockProjectionService.java         # canonical reconstruction
│   ├── StockProjectionWriteService.java    # single authorized stockJson writer
│   ├── StockItemProjection.java            # projection value object
│   ├── InventoryWriteGuard.java            # central mutation guard
│   ├── InventoryMutationClassifier.java    # write path resolution
│   ├── InventoryWriteRegistry.java         # declarative write path map
│   ├── StockMutationTraceGraph.java        # ring buffer (5000 entries)
│   ├── WriteConsistencyScorer.java         # consistency score 0..1
│   ├── MutationCoverageIndex.java          # coverage discovery
│   ├── ScoreTimeSeries.java                # rolling statistics
│   ├── WriteBaselineSnapshotService.java   # pre-enforcement baseline
│   ├── WritePolicyStateMachine.java        # SHADOW→GATED→ENFORCED
│   ├── SafetyGate.java                     # H1–H5 hard + S1–S4 soft rules
│   ├── CooldownController.java             # per-state cooldown
│   ├── DecisionSink.java + 4 impls        # LOG / METRICS / COMPOSITE / ENFORCEMENT
│   ├── EnforcementActivationConfig.java    # per-category activation matrix
│   ├── StockJsonReconciliationSweep.java   # @Scheduled 5min rolling sweep
│   ├── StockJsonWriteModeConfig.java       # LEGACY_WRITE / PROJECTION_ONLY mode gate
│   ├── ProjectionCertificationEngine.java  # @Scheduled 5min evaluation
│   ├── CertificationWindow.java            # rolling 288-sample window
│   ├── CertificationSnapshot.java          # point-in-time state
│   ├── InventoryWriteBlockedException.java # enforcement exception
│   ├── WriteContext.java                   # COMMAND / SESSION / MIGRATION / REBUILD / RESERVATION_CONSUMPTION / UNKNOWN
│   ├── ReadDomainType.java                 # OPERATIONAL / ANALYTICAL / COMPATIBILITY
│   ├── ReadDomain.java                     # @ReadDomain annotation
│   ├── ReadBoundaryReporter.java           # startup topology logger
│   ├── session/                            # Session services
│   │   ├── InventorySessionRepository.java        # interface
│   │   ├── InMemoryInventorySessionRepository.java # @Profile("!jpa") default
│   │   ├── SessionLifecycleService.java
│   │   ├── SessionAggregationService.java
│   │   ├── SessionAdjustmentService.java
│   │   ├── SessionMovementWriter.java
│   │   ├── SessionIdempotencyGuard.java
│   │   └── SessionCertificationFilter.java
│   ├── reservation/                         # Reservation services
│   │   ├── ReservationRepository.java             # interface
│   │   ├── InMemoryReservationRepository.java     # @Profile("!jpa") default
│   │   ├── ReservationService.java
│   │   ├── ReservationAvailabilityService.java
│   │   ├── ReservationConsumptionService.java
│   │   ├── ReservationExpirationService.java      # @Scheduled cleanup
│   │   └── InventoryAvailability.java
│   └── jpa/                                 # JPA adapters (@Profile("jpa"))
│       ├── JpaInventorySessionRepositoryAdapter.java
│       └── JpaReservationRepositoryAdapter.java
```

---

## 3. Physical Truth Pipeline

### Source of Truth Chain

```
StockMovement (immutable, authoritative)
     ↓
StockProjection (reconstructed runtime truth)
     ↓
StockBalanceJpa (persistence projection, optional cache)
     ↓
ProductJpa.stockJson (legacy UI cache — DEPRECATED)
     ↓
DailyStockFactJpa (analytics snapshot)
```

**StockMovement is the only immutable source of truth.** All other stock representations are projections or caches:

| Layer | Role | Authority |
|-------|------|-----------|
| `StockMovementJpa` | Immutable event history | **Authoritative** — never deleted, never updated |
| `StockProjection` | In-memory reconstruction from movements | **Runtime truth** — canonical read model |
| `StockBalanceJpa` | Materialized view per (product, location, unit) | Legacy projection — rebuilt on demand |
| `ProductJpa.stockJson` | UI cache for product detail views | **Frozen cache** — may lag behind truth |
| `DailyStockFactJpa` | Analytics snapshot | Read-only fact, rebuilt daily |

**Mutation rule (non-negotiable):** Any component that writes to `stockJson` or `StockBalanceJpa` without producing a `StockMovement` is creating inconsistency. New code MUST NOT bypass the movement pipeline.

### Write Path (single mutation entry point)

```
Outside contexts (Sales, CRM, controllers)
    │
    ▼
InventoryApplicationService
    │  orchestration: validate → translate → delegate → publish event
    │
    ▼
StockLegacyGateway.applyStockDeltaBatch()
    │  semantic translation: domain StockDelta → legacy StockDeltaLine
    │
    ▼
IStockService.applyStockDeltaBatch()
    │  === SINGLE MUTATION ENTRY POINT (legacy, frozen) ===
    │
    ├──▶ StockCommandService
    │       ├── updates ProductJpa.stockJson
    │       ├── resolves units, locations
    │       ├── mode-gated via StockJsonWriteModeConfig
    │       └── calls StockWriteService
    │             ├── saves StockMovementJpa (immutable event)
    │             └── updates StockBalanceJpa via StockBalanceService
    │
    └──▶ (Phase 5: StockCommandService.setStockJson() is mode-gated)
```

### Projection Pipeline

The system uses a **canonical reconstruction engine** (`StockProjectionService`) that rebuilds stock state from `StockMovementJpa` history:

```
StockMovementJpa ──▶ StockProjectionService ──▶ StockItemProjection
                         │
                         ├──▶ StockProjectionWriteService
                         │       └── merges projection into stockJson metadata
                         │
                         └──▶ StockBalanceRebuildService
                                 └── rebuilds StockBalanceJpa from movements
```

### 4-Plane Mutation Architecture

The system now operates on 4 independent mutation planes:

```
Plane 1 — Movement (physical truth)
  StockMovementJpa — immutable, append-only event history
  Context: COMMAND, SESSION

Plane 2 — Projection (reconstructed truth)
  StockProjectionService — runtime rebuild from movements
  StockJsonWriteModeConfig — LEGACY_WRITE | PROJECTION_ONLY

Plane 3 — Sessions (correction overlay)
  InventorySession — append-only corrections via SESSION movements
  Excluded from certification drift/stability metrics

Plane 4 — Reservations (availability constraint)
  Reservation — claims on stock, never touch stockJson or movements
  available = physical - reserved (computed)
```

---

## 4. Certification Engine

The `ProjectionCertificationEngine` runs on a **5-minute schedule** and evaluates whether the projection is safe to use as the authoritative read model.

### Status Flow

```
NOT_CERTIFIED ──▶ IN_WINDOW ──▶ CERTIFIED
                                    │
                                    ▼
                                DEGRADED (auto-revert)
```

### Certification Window

Rolling 288-sample window (~24 hours at 5min intervals):

| Evaluator | Measures | Weight |
|-----------|----------|--------|
| H1–H3 Hard Invariants | Projection count ≥ 0, matches StoreProduct.piecesParCaisse, baseline non-null | Pre-condition |
| Drift Convergence | |projection - balance| decreasing over window | 60% |
| Correction Volume | null corrections / total < threshold | 20% |
| Trend Stability | rolling convergence slope consistent | 15% |
| Unknown Burst | SESSION-filtered unknown write count / total | 5% |

**Hard Invariants (blocking):**
- **H1:** Projection count must be ≥ 0 for all (product, warehouse, unit)
- **H2:** Projection count must be consistent with `StoreProduct.piecesParCaisse` when unit matches
- **H3:** Projection baseline must be non-null (has been initialized)

**Session Filter:** All SESSION-context writes are excluded from drift, anomaly, and stability calculations. They remain visible in audit logs, trace graphs, and forensic observability.

### Certification Scope

After the 24-hour stability window, the engine may certify the projection. Once `CERTIFIED`, the `StockJsonWriteModeConfig` can switch to `PROJECTION_ONLY`.

**Auto-revert:** If status becomes `DEGRADED` while in `PROJECTION_ONLY` mode, the mode gate reverts to `LEGACY_WRITE` within 60 seconds.

---

## 5. Read-Domain Classification

Phase 5.5 introduced **read boundary enforcement** — every read service is classified by intent into one of three domains:

| Domain | Intent | Services |
|--------|--------|----------|
| **OPERATIONAL** | Business operations, user-facing queries | `StockBalanceService`, `StockBalanceQueryService`, `DashboardStockHealthService` |
| **ANALYTICAL** | Projection rebuild, certification, reconciliation | `StockProjectionService`, `ProjectionCertificationEngine`, `StockProjectionWriteService`, `StockBalanceRebuildService` |
| **COMPATIBILITY** | Legacy stockJson consumers (to be eliminated) | `ProductJsonParser`, `ProduitMapper`, `StockCommandService` |

### Enforcement

At startup, `ReadBoundaryReporter` logs the full topology. Any unannotated bean is visible as missing from the report. Cross-domain read access is detected via `auditReadSource()`. Future enforcement could include compile-time dependency graph validation.

### Migration Path

The COMPATIBILITY domain is temporary. It will be removed when:
- Every `ProductJsonParser.parseStock()` usage has been migrated
- `ProductStockView` no longer depends on `stockJson`
- `ProduitMapper` uses projection exclusively
- Exports use projection
- Controllers no longer expose compatibility paths
- Startup topology reports **zero** COMPATIBILITY beans

---

## 6. Session Protocol

Inventory Sessions provide a **controlled perturbation layer** — corrective reality alignment that generates SESSION-context StockMovements.

### Lifecycle

```
INACTIVE ──▶ OPEN ──▶ COUNTING ──▶ RECONCILING ──▶ APPLYING ──▶ CLOSED
                                                                     ▲
                                                                     │ (also allowed from RECONCILING)
```

### Line Status

```
PENDING ──▶ COUNTED ──▶ MATCH (variance ≈ 0)
                     ├──▶ SHORTAGE (variance < 0)
                     └──▶ OVERAGE (variance > 0)
                              │
                              ▼
                          CORRECTED (movement committed)
```

### Invariants

1. **Sessions never mutate stock directly** — they create `StockMovement` records with `SESSION` context that flow through the standard movement pipeline.
2. **Status transitions are monotonic** — ordinal increases only, no backward movement.
3. **Write-frozen states:** `APPLYING` and `CLOSED` sessions cannot add new lines.
4. **Close guard:** Sessions with uncommitted SHORTAGE/OVERAGE lines cannot be closed.
5. **Append-only:** Each correction creates a new StockMovement. No overwriting, no deletion.
6. **Fast-path refresh:** After each correction commit, the projection is refreshed immediately (eliminating the 5-min reconciliation sweep window for session-applied products).

### Idempotency

Session corrections use a composite idempotency key `(sessionId, productId, unit, attempt)` to prevent duplicate movements under retry. Each correction attempt number is tracked and pre-validated before writing.

### Certification Isolation

All SESSION-context movements are excluded from certification drift, anomaly, and stability metrics. This prevents sessions (which intentionally perturb stock) from degrading the certification status.

---

## 7. Reservation Lifecycle

Reservations are **claims on stock** — they constrain availability but never redefine physical inventory.

### Lifecycle

```
                        ┌──▶ CONSUMED
ACTIVE ─────────────────┼──▶ CANCELLED
                        └──▶ EXPIRED
```

All transitions from ACTIVE are **terminal** — once a reservation leaves ACTIVE, it cannot be re-activated.

### Architecture

```
ReservationService ──▶ ReservationRepository (interface)
    │                       ├── InMemoryReservationRepository (@Profile("!jpa"))
    │                       └── JpaReservationRepositoryAdapter (@Profile("jpa"))
    │
    ├── ReservationPolicy (validateCreate, validateConsume, validateCancel)
    ├── ReservationAvailabilityService
    │       └── available = physical - reserved (computed at query time)
    ├── ReservationConsumptionService
    │       └── marks consumed, records guard trace with RESERVATION_CONSUMPTION context
    └── ReservationExpirationService (@Scheduled)
            └── auto-expires overdue ACTIVE reservations
```

### Invariants

1. **Reservations never touch stockJson, StockBalanceJpa, or StockMovement.**
2. **available = physical - reserved** is computed at query time (never persisted).
3. **Reservation creation validates** against available quantity but does not decrement stock.
4. **Consumption does not itself generate a StockMovement** — it marks the reservation consumed. The physical decrement happens through the normal business operation (sales order, etc.).
5. **Expiry is a background sweep** — configurable interval via `inventory.reservation.expiration-interval-ms`.

### Availability Computation

```
InventoryAvailability {
    productId, unit,
    physicalQuantity     ← from StockProjectionService
    reservedQuantity     ← sum of ACTIVE reservations
    availableQuantity    ← physical - reserved (may be negative)
    reservationCount     ← count of ACTIVE reservations
    computedAt           ← timestamp
}
```

---

## 8. Write Contexts

Every mutation carries an explicit execution context via the `WriteContext` enum:

| Context | Purpose | Generates Movement? |
|---------|---------|-------------------|
| `COMMAND` | User-triggered business operation | Yes |
| `SESSION` | Inventory session correction | Yes |
| `MIGRATION` | Time-bounded migration script | Optional |
| `REBUILD` | System reconciliation / rebuild | No |
| `RESERVATION_CONSUMPTION` | Reservation lifecycle | No (guard trace only) |
| `UNKNOWN` | Unclassified (catchall) | Optional |

**Context propagation:** `InventoryWriteGuard.recordWrite()` always requires an explicit context. `COMPATIBILITY` domain beans use `UNKNOWN` context.

---

## 9. Governance Model

### Write Enforcement (3-tier state machine)

The `WritePolicyStateMachine` implements a graduated enforcement model:

```
SHADOW ──▶ GATED ──▶ ENFORCED
  (log)     (conditional)    (strict)
```

**Transitions:**
- **Advance:** Requires 2 consecutive observations meeting all conditions (hysteresis).
- **Downgrade:** Immediate — any violation triggers instant fallback to previous tier.
- **Cooldown:** Each state has an isolation period before re-evaluation.

**Circuit breaker:** 3+ BLOCK decisions within 60 seconds → force SHADOW with cooldown.

### Policy Decisions

`DecisionSink` separates decision logic from effect execution:

```
InventoryWriteGuard → WritePolicyStateMachine → PolicyDecision
                                                      │
                                          ┌───────────┼───────────┐
                                          ▼           ▼           ▼
                                   LoggingSink  MetricsSink  EnforcementSink
                                                               (dormant by default)
```

### Activation Matrix

Enforcement activation is **per-category** via `EnforcementActivationConfig`:

| Category | Shadow | Gated | Enforced |
|----------|--------|-------|----------|
| `FORBIDDEN_WRITE` | Immediate | Requires baseline safety + coverage ≥ 0.95 | Immediate |
| `MIGRATION` | Immediate | Requires migration-mode flag | Requires active migration |
| `LEGACY` | Immediate | Requires coverage ≥ 0.98 + stable trend | Requires coverage ≥ 0.99 + 24h stability |
| `COMMAND` | Immediate | Always allowed | Always allowed |

**Rollback ladder:**
- **L1:** Set tier to SHADOW (disables all blocking)
- **L2:** Trigger force-unfreeze on activation config
- **L3:** Emergency freeze — manual lock, requires external recovery

### Safety Gates

**Hard gates (blocking):**
- H1: Unknown write outside grace period in GATED mode
- H2: StockJson write while projection mode not certified
- H3: Forbidden write path activated
- H4: Circuit breaker triggered (force SHADOW)
- H5: Emergency freeze active

**Soft gates (warning):**
- S1: Coverage below threshold
- S2: Score trend degrading
- S3: High unknown write ratio
- S4: New unknown fingerprints since baseline

### Observability

- `/api/admin/inventory/write-graph` — mutation traces with per-product/category filtering
- `/api/admin/inventory/write-graph/coverage` — coverage report
- `/api/admin/inventory/write-graph/timeseries` — score time series
- `/api/admin/inventory/write-graph/baseline` — baseline capture/comparison
- `GET /policy` / `POST /policy/revalidate` — policy state
- `GET /policy/activation` — activation matrix
- `POST /policy/activate|deactivate` — manual tier control
- `POST /policy/rollback` / `policy/emergency-freeze|recover` — rollback actions
- `GET /stockjson/mode` — current write mode
- `POST /stockjson/mode?mode=PROJECTION_ONLY` — mode switch
- `GET /stockjson/certification` — certification status

---

## 10. JPA Persistence (Phase 7.1)

Both session and reservation repositories support **profile-switchable** persistence:

```
InventorySessionRepository (interface)
    ├── InMemoryInventorySessionRepository (@Profile("!jpa"))
    └── JpaInventorySessionRepositoryAdapter (@Profile("jpa"))
            └── JpaInventorySessionRepository (Spring Data JPA)
                    ├── inventory_session table
                    └── inventory_session_lines table

ReservationRepository (interface)
    ├── InMemoryReservationRepository (@Profile("!jpa"))
    └── JpaReservationRepositoryAdapter (@Profile("jpa"))
            └── JpaReservationRepository (Spring Data JPA)
                    └── inventory_reservations table
```

**Invariant preservation:** JPA entities are persistence models, distinct from domain aggregates. Mapping between them uses `reconstruct()` static factories that bypass normal constructors to set all fields (including status, timestamps) without triggering state machine validations.

**Default profile:** In-memory is the default (`@Profile("!jpa")`). Activate `spring.profiles.active=jpa` to switch to database-backed storage.

---

## 11. Migration Roadmap

### Completed

| Phase | Description | Key Outcome |
|-------|-------------|-------------|
| 1 | Domain foundation (32 files) | Pure domain model, enums, events, API interfaces, ACL |
| 2 | Execution boundary | InventoryApplicationService, StockLegacyGateway, event publisher |
| 3 | Observability, classification, baseline | Mutation auditor, write registry, classifier, trace graph, scorer, coverage index, time series, baseline snapshot |
| 4 | Policy engine + state machine | SHADOW→GATED→ENFORCED, safety gates, cooldowns, circuit breaker, decision sink, activation config |
| 5.1 | Projection writer | Single authorized stockJson writer |
| 5.2 | Reconciliation sweep | @Scheduled 5min rolling correction |
| 5.3 | Legacy write gating | StockJsonWriteModeConfig (LEGACY_WRITE/PROJECTION_ONLY) |
| 5.4 | Projection certification | Rolling 288-sample window, H1–H3 invariants, stability + maturity evaluation |
| 5.5 | Read boundary enforcement | ReadDomainType (OPERATIONAL/ANALYTICAL/COMPATIBILITY), @ReadDomain, startup topology |
| 6 | Inventory sessions | Full lifecycle, SESSION-context movements, certification isolation, fast-path projection refresh |
| 7 | Stock reservations | Full lifecycle, availability constraint layer, consumption through guard, expiry sweep |
| 7.1 | JPA persistence | Profile-switchable JPA adapters for sessions and reservations |

### Upcoming

| Phase | Description | Success Criteria |
|-------|-------------|-----------------|
| **7.2** | ARCHITECTURE.md | This document |
| **8** | COMPATIBILITY collapse | Remove `ProductJsonParser`, `ProductStockView`, `stockJson` column. All reads through projection. |

---

## 12. Extension Guidelines

### Adding a New Mutation Path

1. Identify the `WriteContext` (COMMAND, SESSION, MIGRATION, etc.)
2. Ensure the path creates a `StockMovementJpa` record
3. Register in `InventoryWriteRegistry` (for classification)
4. Call `InventoryWriteGuard.recordWrite()` with explicit context
5. If bypassing `StockCommandService`, ensure `stockJson` mode-gate is respected

### Adding a New Read Service

1. Annotate with `@ReadDomain(OPERATIONAL|ANALYTICAL|COMPATIBILITY)`
2. Use `StockProjectionService` for runtime truth
3. Avoid direct `JpaStockBalanceRepository` queries in new code
4. If reading `stockJson`, mark as COMPATIBILITY (temporary)

### Adding a New Aggregate

1. Define domain class + value objects + events in `domain/` sub-package
2. Define repository interface in `internal/`
3. Implement in-memory version (`@Profile("!jpa")`) for tests
4. Implement JPA entity + Spring Data repo + adapter (`@Profile("jpa")`) for production
5. Add `reconstruct()` static factory to domain class for JPA mapping
6. Wire via constructor injection — never `@Autowired(required = false)` except for guard/mode-gate

### Verification

- Compilation: `mvn compile`
- Tests: `mvn test` (527 tests, 0 failures expected)
- Default enforcement: SHADOW (zero behavioral change)
- Default mode: LEGACY_WRITE (zero behavioral change)
- Default profile: in-memory repos (zero database dependency)
