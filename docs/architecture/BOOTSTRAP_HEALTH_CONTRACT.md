# Bootstrap Health Contract

## Endpoint

```
GET /api/setup/status
```

## Response (JSON)

```json
{
  "state": "INITIALIZING" | "READY",
  "setupRequired": true | false,
  "adminExists": true | false,
  "completed": true | false,
  "step": "PENDING" | "COMPANY" | "ADMIN" | "LOCATION" | "DONE"
}
```

## Type: `BootstrapState` (Java enum)

```java
public enum BootstrapState {
    INITIALIZING,
    READY
}
```

Monotonic invariant: `INITIALIZING → READY`, never reverts. Enforced by `SetupStateService.markInitialized()` via `AtomicBoolean.compareAndSet(false, true)`.

## Field Semantics

| Field | Type | Always present | Description |
|-------|------|----------------|-------------|
| `state` | `BootstrapState` | Yes | Backend initialization status. `INITIALIZING` during `ApplicationInitializer` execution (DB init, migrations, legacy detection). `READY` once `ApplicationInitializer` has completed. |
| `setupRequired` | `boolean` | Yes | Indicates that setup completion is not finalized. **Does not guarantee wizard availability** — legacy partial data may block the wizard while `setupRequired` remains `true`. |
| `adminExists` | `boolean` | Yes | At least one user with ADMIN role exists. |
| `completed` | `boolean` | Yes | Setup wizard has been completed (`step === "DONE"`). |
| `step` | `String` | Yes | Current setup wizard step. `PENDING` in clean installs. |

## Consumer Contracts

### Electron (`main.cjs`)

- Polls `/api/setup/status` every 600ms, 120s timeout.
- Reads `json.state`.
- **Ready** when `json.state === 'READY'` → sets `startupPhase = 'BACKEND_READY'`, broadcasts via IPC.
- **Failed** when timeout expires without `READY` → `startupPhase = 'BACKEND_FAILED'`.
- Ignores all other response fields (setup info is for Angular).
- Aborts early if backend process exits (exit code != null).

### Angular (`BackendHealthService`)

- `check()` calls `/api/setup/status`, reads `response.state`.
- If `state === 'READY'` → sets `stateSignal` to `READY`.
- If state is absent (backward compat during migration window) → defaults via `?? 'READY'`.
- If state is present and not `'READY'` → sets `stateSignal` to `'INITIALIZING'`.
- `updatePhase()` is the primary path for Electron app (via IPC `startup-phase` channel).

### Angular (`AppComponent`)

- Listens to IPC `startup-phase` broadcasts from Electron.
- On `'BACKEND_READY'` → calls `markBackendReady()` → closes splash.
- On `'BACKEND_FAILED'` → shows error, auto-retries up to 2 times.
- `getStartupState()` IPC query is catch-up path for late renderer load.

## State Transition Diagram

```
Backend JVM starts
    ↓
Spring context loads → beans created (SetupController, SetupStateService, JPA repos)
    ↓
Tomcat accepts HTTP on port <port>
    ↓
GET /api/setup/status → state: "INITIALIZING"  (controller wiring complete, no DB dependency)
    ↓
ApplicationReadyEvent fires → ApplicationInitializer runs
  ├─ DB init (H2 auto-started by Spring Boot before this point)
  ├─ Setup state init
  ├─ Legacy detection
  ├─ Migrations
  └─ markInitialized() via compareAndSet(false, true)
    ↓
GET /api/setup/status → state: "READY"
    ↓
Electron detects READY → broadcasts IPC → Angular closes splash
```

## Component Load Order (Spring Boot)

1. Auto-configuration (H2 datasource, JPA, web server)
2. `SetupStateService` — depends on `JpaSetupStateRepository` (Spring Data, available after step 1)
3. `SetupController` — depends on `SetupStateService`
4. Tomcat starts accepting HTTP → `/api/setup/status` is already wired
5. `ApplicationReadyEvent` published → `ApplicationInitializer` runs

**Guarantee**: The controller is fully created and its repository dependency is functional before Tomcat accepts connections. No lazy initialization or late-wired beans in the `/api/setup/status` path.

## Threading Model

- `ApplicationReadyEvent` runs on Spring's main lifecycle thread.
- `ApplicationInitializer` is synchronous — HTTP is accepted but responses during init show `INITIALIZING`.
- `SetupStateService.initialized` is `AtomicBoolean` → safe to read from controller threads.
- `compareAndSet(false, true)` prevents accidental double-fire or regression of the flag.
- No locking or synchronization required.

## Contract Guarantees

1. `/api/setup/status` is always reachable once Tomcat starts (returns 200). Controller and its dependencies are fully wired before the embedded web server accepts connections.
2. `state` transitions monotonically: `INITIALIZING` → `READY`. Never reverts. Enforced by `AtomicBoolean.compareAndSet(false, true)`.
3. All other fields are stable after `READY`; during `INITIALIZING` they may be incomplete (step may be `PENDING`).
4. No authentication required — this is the bootstrap health endpoint.
5. 100% backward compatible with consumers that ignore `state` — the existing lifecycle remains unchanged.

## Test Scenarios

| Scenario | Expected state | Setup fields |
|----------|---------------|--------------|
| Clean install, backend just started | `INITIALIZING` | `setupRequired: true, completed: false, step: PENDING` |
| Clean install, init done | `READY` | `setupRequired: true, completed: false, step: PENDING` |
| Previously configured, init done | `READY` | `setupRequired: false, completed: true, step: DONE` |
| Partial legacy data, init done | `READY` | `setupRequired: true, completed: false, step: PENDING` (wizard blocked) |
| Backend process exits | N/A (404/connection refused) | N/A |
