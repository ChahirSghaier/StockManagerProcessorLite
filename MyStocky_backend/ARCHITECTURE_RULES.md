# Architecture Rules — SMP Lite Backend

## Purpose

This document defines the **architectural invariants** of the project. These rules are mandatory and must not be simplified, bypassed, or refactored without explicit instruction.

**Read this file before proposing any refactoring.**

---

## Stability Baseline

| Invariant | Status |
|-----------|--------|
| **649 tests pass** — 0 failures, 0 errors | ✅ |
| **MongoDB fully removed** — runtime, tests, infrastructure | ✅ |
| **JPA is the sole persistence mechanism** | ✅ |
| **MongoDB→JPA migration complete** — no Mongo artifacts remain | ✅ |
| **`BootstrapState` ready signal** — `INITIALIZING → READY`, monotonic | ✅ |
| **Electron/persistence decoupled** — no DB filename, profile, or SSL in launcher | ✅ |
| **SQLite is the production database** — H2 removed from runtime, kept only for tests | ✅ |

---

## StockMovement Four-Layer Contract

This architecture is **intentional and stable**. Do **not** merge, rename, collapse, or bypass these classes.

### Layers

| Class | Layer | Responsibility |
|-------|-------|----------------|
| `StockMovementRequest` | REST DTO | Input payload received by controllers. Converts to `StockMovementCommand` via `toCommand()`. |
| `StockMovementCommand` | Service DTO | Internal command object used only inside the service layer and business workflow. Never exposed through REST. |
| `StockMovementResponse` | REST DTO | Output payload returned by controllers. Built from `StockMovementCommand` via `from(...)`. |
| `StockMovementJpa` | Persistence | JPA `@Entity` mapped to the database. Never exposed directly to the API. |

### Required Data Flow

#### Write path

```
HTTP Request
       │
       ▼
StockMovementRequest          (REST input — controller layer)
       │
       ▼  toCommand()
StockMovementCommand          (service command — business layer)
       │
       ▼  StockWriteService
StockMovementJpa              (persistence — repository layer)
       │
       ▼
Database
```

#### Read path

```
Database
       │
       ▼
StockMovementJpa              (persistence — repository layer)
       │
       ▼  StockQueryService
StockMovementCommand          (service command — business layer)
       │
       ▼  StockMovementResponse.from(...)
StockMovementResponse         (REST output — controller layer)
       │
       ▼
HTTP Response
```

### Forbidden Changes

Do **not**:

- expose `StockMovementJpa` through REST
- expose `StockMovementCommand` through controllers
- use `StockMovementRequest` inside services
- use `StockMovementResponse` inside business logic
- merge `Request` and `Response`
- merge `Command` and `Response`
- merge `Command` and `JPA`
- replace the four-layer architecture with fewer DTOs
- remove converter methods (`toCommand()`, `from(...)`) without explicit validation
- delete classes because they "look redundant"

---

## General Architecture Invariants

- **Controllers never manipulate JPA entities.** Controllers receive `Request` DTOs and return `Response` DTOs.
- **Business services never depend on REST DTOs.** Services receive internal command/domain objects and return domain/command objects.
- **Repositories only manipulate JPA entities.** Repositories return `@Entity` objects, never DTOs.
- **Persistence entities are never exposed through REST.** Mapping to response DTOs happens in services or dedicated mappers.

---

## Replace First, Delete Later

Every refactoring that removes a class, mapper, converter, or DTO **must** follow this sequence:

1. Introduce the replacement.
2. Migrate every consumer.
3. Compile.
4. Run the complete test suite (642 tests — 0 failures).
5. Verify that the old implementation has **zero remaining usages** (compile + grep).
6. **Obtain explicit approval** before deleting anything.

Deletion is **never** automatic. If there is ambiguity, stop and ask.

---

---

## Bootstrap Contract Invariants

The following rules define the **startup responsibility split** between Electron and the backend:

### Responsibility Split

| Concern | Owner | Details |
|---------|-------|---------|
| Backend process lifecycle | Electron (`main.cjs`) | Spawn, monitor, restart, kill |
| Backend readiness signal | Electron (`main.cjs`) | Polls `/api/setup/status`, checks `json.state === "READY"` |
| Persistence initialization | Spring Boot (`ApplicationInitializer`) | SQLite startup, schema via `ddl-auto=update`, migrations |
| Backend initialization state | `SetupStateService` | `AtomicBoolean`, monotonic `INITIALIZING → READY` |

---

## Electron Security Invariants

| Setting | Value | Rationale |
|---------|-------|-----------|
| `contextIsolation` | `true` | Prevents renderer from accessing Node.js APIs |
| `nodeIntegration` | `false` | Disables `require()` in renderer |
| `sandbox` | `true` | Chromium sandbox restricts renderer process |
| `webSecurity` | `false` | Required: `smp://` custom protocol → `http://127.0.0.1` backend communication |

`webSecurity: false` is an intentional exception. Chromium's same-origin policy blocks the non-standard `smp://` origin from making fetch requests to `http://127.0.0.1:8080/api/*`, even with backend CORS configured. The custom protocol architecture requires this override.

**Validating conditions**:
- Frontend assets are fully bundled locally (no remote content)
- `setWindowOpenHandler` blocks all popup windows
- Backend is bound to `127.0.0.1` only (no external network exposure)
- `sandbox: true` + `contextIsolation: true` prevent privilege escalation from renderer
- No credentials or API secrets are exposed to the renderer context

**Forbidden regressions**:
- Enable `nodeIntegration`
- Disable `contextIsolation`
- Remove `sandbox` without addressing the renderer attack surface
- Remove the localhost-only backend restriction
- Change `webSecurity` without redesigning the frontend/backend communication model

---

### Frozen Contracts

1. **Bootstrap health endpoint**: `GET /api/setup/status` is the **only** contract between Electron and the backend for readiness detection. No other endpoint may be used.
2. **`BootstrapState` enum**: The `state` field uses `BootstrapState` (`INITIALIZING`, `READY`). The transition is strictly monotonic — enforced by `AtomicBoolean.compareAndSet(false, true)`.
3. **No persistence coupling in Electron**: Electron must not detect, name, or assume any database filename, driver, dialect, or schema behavior. All persistence concerns belong to Spring Boot.
4. **No profile coupling**: Electron must not pass `-Dspring.profiles.active=*` flags. Profile selection is an `application.properties` concern.
5. **No SSL/TLS in Electron**: TLS termination is not part of the runtime model. Electron connects to `http://127.0.0.1:<port>`.
6. **No standalone launcher**: The only supported runtime entry point is Electron → Embedded JRE → Spring Boot. `run-backend.ps1`/`.bat` are deleted.

### Forbidden Patterns

- Reading `json.completed` or `json.step` in Electron (those fields belong to Angular)
- Passing `-Dspring.jpa.hibernate.ddl-auto` from Electron
- Checking for any database file (`.db`, `.sqlite`, `.mv.db`) in Electron
- Adding SSL keystore generation in Electron
- Re-introducing H2 as a runtime dependency
- Adding any database profile flag in Electron
- Checking for `.mv.db`, `.db`, `.sqlite`, or any database-specific files in Electron
- Importing `spring-boot-starter-data-mongodb` in `pom.xml`
- Adding MySQL connector dependency without explicit Phase 3.3 decision reversal

---

## Decision Rule

If there is any conflict between the existing code and a requested task:

- stop
- explain the ambiguity
- propose alternatives
- wait for validation

Do **not** make architectural decisions independently.

This rule overrides any optimization or simplification heuristics.
