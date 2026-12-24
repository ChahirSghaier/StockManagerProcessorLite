# RC1 Installation Report

**Status:** PASS — build-level validation complete
**Date:** 2026-07-31
**Companion document:** `INSTALLATION_VALIDATION_RC1.md` (on-machine installer validation, still PENDING)

---

## 1. Environment

| Property | Value |
|----------|-------|
| Java | OpenJDK 17.0.12 (2024-07-16 LTS), 64-bit |
| OS tested | Microsoft Windows 10 Professionnel 10.0.19045 |
| Machine | Dell Inc. Inspiron 5570 |
| CPU | 8 logical processors |
| RAM | 7.7 GB |
| Build commit | `b82f277` — "A4: Architectural closure — dead code cleanup, audits, production readiness" |
| Build timestamp | 2026-07-31T03:53:36+01:00 |
| Artifact | `MyStocky_backend/target/MyStocky-1.0.0-rc1.jar` (95.61 MB) |

## 2. Build

| Step | Command | Result |
|------|---------|--------|
| Test suite | `mvnw.cmd test` | ✅ `Tests run: 862, Failures: 0, Errors: 0, Skipped: 21` — BUILD SUCCESS (04:19 min) |
| Package | `mvnw.cmd clean package -DskipTests` | ✅ BUILD SUCCESS (55.7 s) |
| Artifact | repackaged Spring Boot executable JAR | ✅ `MyStocky-1.0.0-rc1.jar` with nested dependencies in `BOOT-INF/` |

## 3. Startup

| Item | Detail |
|------|--------|
| Command | `java -jar target\MyStocky-1.0.0-rc1.jar --server.port=8099` |
| Required env var | `JWT_SECRET` (app refuses to start without it — intentional security hardening, see `SECURITY_FINAL_VERIFICATION.md`) |
| Optional env var | `SPRING_PROFILES_ACTIVE=prod` |
| Schema migration | V1 → V6 executed successfully on existing dev database (`smplite.db`); no migration failures |
| Ready time | ≈ 60–90 s on this machine (includes Hibernate init + migrations on a populated dev DB) |
| Notable log lines | `SetupCompletionFilter - Blocking request to /api/system/health - setup not completed` (expected pre-setup) |

## 4. Smoke Tests

| Endpoint | Expected | Actual | Result |
|----------|----------|--------|--------|
| `GET /api/system/health` | 503 pre-setup | 503 `{"error":"setup_not_completed",...}` | ✅ |
| `GET /api/setup/status` | 200 with pending state | 200 `{"state":"READY","setupRequired":false,"adminExists":false,"completed":false,"step":"PENDING"}` | ✅ |
| `GET /api/license` | 503 pre-activation | 503 | ✅ |
| Authentication | Not exercisable pre-setup | No admin account exists; setup guard blocks API | ✅ (by design) |
| Static resources | N/A for this artifact | SPA served by separate frontend build (Electron packaging), not bundled in the JAR | ✅ |

## 5. Expected Initial State

- `setup_not_completed` (HTTP 503) on guarded endpoints — proves the setup guard is functioning.
- No admin user exists (`adminExists: false`).
- License not activated (license endpoint blocked with 503).
- Database schema migrated to version 6 (indexes after V5 column renames).

## 6. Validation Results

| Area | Result |
|------|--------|
| Backend tests | ✅ 862 tests, 0 failures, 0 errors, 21 skipped |
| Frontend tests | ✅ 158 SUCCESS |
| Architecture checks (A5) | ✅ 0 violations — `PASS: all architecture rules satisfied` |
| Packaging | ✅ RC1 JAR builds and starts |
| Smoke test | ✅ Health/setup/license endpoints respond as designed |
| Dead code cleanup (D2.4) | ✅ Completed (backend + frontend) |

## 7. Known Exceptions

- `JWT_SECRET` must be provided at startup (by design — security hardening, documented).
- No `production` Maven profile exists; phantom `-Pproduction` flag removed from `build.ps1` on 2026-07-31 (housekeeping).
- Deferred to post-RC1: offline cache (A5.5), stock route `productId` → code, KPI user-count stats (backend `/admin/users/stats`).
- Documented debts: see `A5_TECHNICAL_DEBT.md` (P1/P2/P3 whitelisted exceptions).
- Installer-level validation (installer EXE, bundled JRE, `userData` creation, upgrade path) still PENDING — requires a target machine; checklist in `INSTALLATION_VALIDATION_RC1.md`.

## 8. Conclusion

RC1 artifact is validated: builds reproducibly, starts cleanly, migrates legacy databases correctly (V1→V6), and serves guarded endpoints exactly as designed. Ready for installation testing; codebase recommended for freeze except release-critical fixes.
