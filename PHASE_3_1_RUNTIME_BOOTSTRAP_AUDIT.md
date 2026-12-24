# Phase 3.1.0 — Runtime Bootstrap Audit

**Status**: READ ONLY (analysis complete)  
**Inspected files**:

| Layer | File | Role |
|-------|------|------|
| Electron | `MyStocky/electron/main.cjs` | Backend spawn, health poll, IPC broadcasts, port discovery |
| Electron | `MyStocky/electron/preload.cjs` | IPC bridge (sync `get-backend-port`, async phase broadcasts) |
| Backend | `SetupController.java` | `/api/setup/status` endpoint |
| Backend | `SetupStatusResponse.java` | DTO: `{completed, step, setupRequired, adminExists}` — **no `state` field** |
| Backend | `SetupStateService.java` | Setup step state machine (PENDING→...→DONE) |
| Backend | `ApplicationInitializer.java` | Post-startup init (DB, migrations, legacy detection) |
| Angular | `app.component.ts` | Splash screen orchestration, IPC listener, `markBackendReady` |
| Angular | `backend-health.service.ts` | `stateSignal` (UNKNOWN→INITIALIZING→READY→FAILED) + legacy `statusSignal` |
| Angular | `startup-diagnostic.service.ts` | Diagnostic step state machine (WAITING→CHECKING→OK→FAILED) |
| Angular | `smp.types.ts` (line 40-47) | `SetupStatusResponse` TS interface — **has `state?: string`** (optional) |
| Angular | `setup.repository.ts` | HTTP GET to `/setup/status` |
| Angular | `splash-screen.component.ts` | UI rendering of diagnostics |

---

## Bootstrap Flow (End-to-End)

```
Electron onReady()
  ├─ killStaleBackend(8080)              // kill any Java on 8080
  ├─ isPortInUse(8080) → fallback 8081..8090
  ├─ startBackend()                       // spawn java -jar backend.jar
  │   ├─ -Dspring.profiles.active=sqlite  // ← no 'sqlite' profile exists
  │   ├─ -Dserver.port=<port>
  │   ├─ -Dspring.jpa.hibernate.ddl-auto=none  // only if smplite.db exists
  │   └─ env.LICENSE_SIGNING_SECRET
  ├─ createWindow()                       // show splash screen immediately
  └─ waitAndNotifyBackend()
       └─ waitForBackend(120_000ms)
            └─ poll GET /api/setup/status every 600ms
                 └─ check json.state === 'READY'  ★ P0 BUG ★ never true

Angular AppComponent.ngOnInit()
  ├─ machineFingerprint.init()
  ├─ define diagnostic step [{ key: 'BACKEND', state: 'WAITING' }]
  ├─ startElectronStartup()
  │   ├─ api.getStartupState()           // synchronous catch-up
  │   │   └─ if phase === BACKEND_READY → markBackendReady()
  │   └─ api.onStartupPhase(callback)    // real-time listener
  │       └─ if BACKEND_READY → markBackendReady()
  │         if BACKEND_FAILED → auto-retry (max 2)
  └─ if browser: backendHealth.checkCurrent()

When backend ready:
  markBackendReady()
    → startupDiagnostic.update('BACKEND', 'OK')
    → closeSplash()                       // after MIN_SPLASH_MS (3s)
    → api.markUiReady()
    → maybeStartReplay()

On app close:
  before-quit → POST /api/shutdown → killProcess → app.quit()
```

---

## Critical Findings

### P0 — Health Check Contract Mismatch

**File**: `main.cjs:257`  
**Expected by Electron**: `json.state === 'READY'`  
**Actual response** (`SetupStatusResponse.java`):

```json
{ "setupRequired": true, "adminExists": false, "completed": false, "step": "PENDING" }
// no "state" field at all
```

**Consequence**: `waitForBackend()` always times out after 120s → splash never closes → user sees `BACKEND_FAILED`.

**Why Angular works**: `smp.types.ts:46` declares `state?: string` (optional), and `backend-health.service.ts:60` uses `const state = response.state || 'READY'`. So Angular defaults to `'READY'` when `state` is `undefined` — working by accident.

**Fix options**:
1. Add `state` field to `SetupStatusResponse.java` (return `"READY"` when backend is reachable, regardless of setup status).
2. Change `main.cjs:257` to check `json.completed === true` instead (but then Electron would reject un-configured backends).
3. Rename health endpoint concept: `/api/health` with explicit `UP`/`DOWN` vs `/api/setup/status` with setup info.

**Recommendation**: Option 1 — simplest, least invasive. Add `String state` to the DTO, set to `"READY"` when backend is up, `"INITIALIZING"` during `ApplicationInitializer` execution. This makes Electron's check pass while setup wizard still determines routing.

---

### P1 — Database File Detection

**File**: `main.cjs:301-309`

```js
const dbPath = path.join(app.getPath('userData'), 'smplite.db');
// ...
...(fs.existsSync(dbPath) ? ['-Dspring.jpa.hibernate.ddl-auto=none'] : []),
```

H2 on Windows produces `smplite.mv.db`, not `smplite.db`. The `ddl-auto=none` flag is **never** set after first launch. Hibernate will try to recreate tables on every startup, which may fail or cause data loss if schema drift occurs.

**Recommendation**: Check for `smplite.mv.db` (or use glob/Spring profile detection).

---

### P1 — Stale Profile `sqlite`

**File**: `main.cjs:306` — `-Dspring.profiles.active=sqlite`  
No `application-sqlite.properties` or `application-sqlite.yml` exists in the backend. The profile is a no-op; Spring silently falls back to default `application.properties` (H2).

**Recommendation**: Change to `-Dspring.profiles.active=embedded` (matching the ADR from Phase 3.0), and create `application-embedded.properties` when persistence provider abstraction is done.

---

### P2 — Dual Communication Channels

Electron broadcasts phase changes via IPC `startup-phase`, and Angular independently queries `getStartupState`. Both paths handle the same information with slightly different logic:

- IPC listener calls `backendHealth.updatePhase()` (sets `stateSignal`)
- `getStartupState` also calls `backendHealth.updatePhase()` but also directly calls `markBackendReady(true)` with `force=true` (skips `isConnected()` check)
- `retryBackend()` calls `api.restartBackend()` which returns `{ok}` but doesn't set the phase directly — relies on IPC listener or timeout

Race condition risk: if IPC `BACKEND_READY` arrives before `getStartupState` resolves, `startupPhase` value from `getStartupState` might be stale `STARTING_BACKEND`, causing a transient state regression.

**Recommendation**: Consolidate to a single path. IPC `startup-phase` should be the source of truth; `getStartupState` should only handle the case where IPC was missed (e.g., renderer loaded after broadcast). Add timestamps or sequence numbers to IPC messages.

---

### P2 — `companySetupExists` Phantom Field

**File**: `smp.types.ts:43` — `companySetupExists: boolean`  
The backend `SetupStatusResponse.java` doesn't have this field. It's always `undefined` on Angular side. No code reads it, so it's harmless but misleading.

**Recommendation**: Remove from the TS interface, or add it to the Java DTO (set to `companySetupRepository.count() > 0`).

---

### P2 — Angular `BackendHealthService.check()` Writes Both Signals

`BackendHealthService` has two signals:
- `stateSignal` — source of truth, updated by `updatePhase()` from IPC and by `check()` fallback
- `statusSignal` — legacy, updated only by `check()` (used in settings "Test Connection")

On line 60-61:
```ts
const state = response.state || 'READY';
this.stateSignal.set(state === 'READY' ? 'READY' : 'INITIALIZING');
```

If a future backend adds `state: "SETUP_REQUIRED"`, Angular would set `stateSignal` to `INITIALIZING` (not matching `READY`), blocking splash close.

**Recommendation**: Inline the health check into `ApplicationInitializer`'s lifecycle. After `ApplicationReadyEvent` completes, the backend should be fully ready. The `state` on `/api/setup/status` should always be `"READY"` once the HTTP connector is accepting requests.

---

### P2 — No Migration for SetupState After DB File Detection

If a new version has migrations and the DB file exists, `ddl-auto=none` prevents schema changes, but there's no Flyway/Liquibase migration framework in place. `ApplicationInitializer` runs manual migrations in Steps 2.5, 4, 4.5, 4.6, 4.7 — but these depend on `@Autowired(required = false)` services that may or may not be present.

**Recommendation**: Document migration strategy in ADR. Consider lightweight version table or Flyway for future schema changes.

---

### P3 — Port Discovery Race

`isPortInUse` uses `netstat` which takes ~500ms. During this time, another process could grab the port. The retry range is limited (8080-8090).

**Recommendation**: Acceptable risk for single-user desktop app. No action needed.

---

### P3 — No Backend Readiness Probe Before Shutdown

`before-quit` fires `POST /api/shutdown` with 3s timeout and then `killProcess`. If backend is in the middle of `ApplicationInitializer`, the shutdown request may fail.

**Recommendation**: Acceptable. The `SIGKILL` fallback after 3s ensures the process dies.

---

## Summary Table

| # | Severity | Finding | File | Fix |
|---|----------|---------|------|-----|
| 1 | **P0** | `json.state === 'READY'` never matches — no `state` field in response | `main.cjs:257` + `SetupStatusResponse.java` | Add `state` field to DTO, return `"READY"` |
| 2 | **P1** | DB file checked as `smplite.db` but H2 stores `smplite.mv.db` | `main.cjs:301,309` | Check for `.mv.db` variant |
| 3 | **P1** | `-Dspring.profiles.active=sqlite` — no matching profile | `main.cjs:306` | Change to `embedded` |
| 4 | **P2** | Dual IPC/query channels — potential race | `app.component.ts:88-115` | Consolidate to single source of truth |
| 5 | **P2** | `companySetupExists` in TS interface, absent from Java DTO | `smp.types.ts:43` | Sync interface with backend |
| 6 | **P2** | `BackendHealthService.check()` sets state to `INITIALIZING` for non-READY states | `backend-health.service.ts:60-61` | Keep `stateSignal` always `READY` after HTTP reachable |
| 7 | **P2** | No schema migration framework | `ApplicationInitializer.java` | Add ADR, consider Flyway |
| 8 | **P3** | Port discovery race | `main.cjs:105-126` | Acceptable for desktop app |
| 9 | **P3** | No readiness probe before shutdown | `main.cjs:686-693` | Acceptable, SIGKILL fallback |

---

## Fix Priority Order (Recommended)

1. **3.1.1** — Fix P0 health contract: add `state` field to `SetupStatusResponse.java`, ensure `BackendHealthService` uses it consistently
2. **3.1.2** — Remove `bin/`, old launchers, stale MongoDB config, SSL keystore references (from Phase 3.0 audit)
3. **3.1.3** — Centralize persistence detection: fix DB file check, create `embedded` profile
4. **3.1.4** — Add bootstrap guards: health contract compliance tests, no MongoDB refs, correct DB detection
5. **3.1.5** — Consolidate Angular Electron startup channels (P2 #4)
6. **3.1.6** — Clean up phantom types / stale code references (P2 #5)

---

## Next Step

Phase 3.1.1 — Unify health contract between Electron ↔ Backend. Create `BOOTSTRAP_HEALTH_CONTRACT.md` defining the exact contract, then implement the fix.
