# SMP Lite RC1 Final Release Report

**Target tag:** `v1.0.0-rc1`
**Validation date:** 2026-07-22
**Decision:** READY TO TAG

## Executive Summary

SMP Lite RC1 is release-candidate ready. The build, test suites, audits, SQLite bootstrap, packaging database generation, and runtime migration scenarios are reproducible.

The main RC1.8 closure risk, SQLite startup failure on legacy databases, is closed. The application now owns SQLite schema evolution through a versioned migration runner and does not require deleting `smplite.db`.

Frontend API alignment is also closed: no production frontend HTTP call remains pointed at a missing backend route.

## Architecture Summary

| Area | Status | Notes |
|---|---|---|
| Frontend layers | PASS | 0 architecture violations across 207 files. |
| Signal Store contract | PASS | 18/18 stores conform. |
| Offline-first architecture | PASS | SQLite remains application-owned; no Flyway coupling was introduced. |
| SQLite schema ownership | PASS | `schema.sql` is the canonical schema; migrations upgrade existing databases in place. |
| Packaging schema source | PASS | Packaged `smplite.db` is generated from the canonical runtime schema. |

## Testing Summary

| Suite | Result |
|---|---|
| Backend full suite | 818 passing, 0 failures, 0 errors, 12 skipped |
| SQLite migration tests | 21 passing |
| Frontend unit tests | 118/118 passing |
| Targeted stock-info regression tests | 32/32 passing |
| TypeScript test compilation | PASS |

## Build Summary

| Build/Package | Result |
|---|---|
| Angular production build | PASS, 0 errors, 0 warnings |
| Backend package | PASS, backend JAR produced |
| SQLite template database | PASS, schema version 3, integrity OK |
| Packaged backend runtime smoke | PASS across fresh, legacy, partial, and current SQLite databases |

## Audit Summary

| Audit | Result |
|---|---|
| Enum verification | 14/14 matched |
| DTO audit | 61% coverage; remaining gaps classified |
| Endpoint audit | 213/238 covered (89%) |
| Endpoint core coverage | 178/190 (94%) |
| Endpoint optional coverage | 19/22 (86%) |
| Endpoint Enterprise coverage | 16/26 (62%) |
| Frontend-only missing backend calls | 0 |
| Architecture audit | 0 violations |
| UX audit | 92/92 pass |

Endpoint exceptions are documented in `docs/audit/ENDPOINT_EXCEPTION_MATRIX_RC1.md`. The frontend API correspondence table is documented in `docs/audit/FRONTEND_API_ALIGNMENT_RC1_8.md`.

## Known Limitations

- Thermal printer backend routes are deferred; frontend no longer calls missing `/api/printers/*` endpoints.
- POS cash movement, cash verification, and daily-session reconciliation contracts are deferred.
- Service revenue analytics are deferred.
- Stock-info product analytics projection is deferred until a backend contract exists.
- Advanced pricing analytics, intent graph tools, cross-domain explainability, and causal/system coverage health are Enterprise-oriented deferrals.
- Local health can report DEGRADED when disk space is below the configured watchdog threshold; this is an operational warning, not a bootstrap failure.

## Deferred RC2 Work

RC2 planning is tracked in `../../RC2_BACKLOG.md` and grouped into:

- Core: endpoint aliases, service-definition creation, agent invoice listing, purchase traceability, POS cash/reconciliation, and printer contract decisions.
- Optional: service revenue analytics, e-invoice compliance cards, dashboard optimization settings, stock-info projection, and desktop health threshold tuning.
- Enterprise: advanced pricing, causal, explainability, intent graph, and system health capabilities.
- Audit improvements: stable exception files, clearer DTO projection classification, CI audit artifacts, and SQLite smoke stages.

## Git Readiness

The release contents are ready for review and commit. Tagging should be performed after the current release-closure changes are committed and the working tree is clean.

Recommended final commands before tagging:

```bash
npm run ci:audit
npm run build
npm test -- --watch=false --browsers=ChromeHeadless
```

```bash
cd ../MyStocky_backend
./mvnw.cmd test
./mvnw.cmd package -DskipTests
```

## Recommendation

**READY TO TAG**

RC1 can proceed to tag preparation after committing the release-closure changes. Optional analytics, Enterprise-only modules, deferred printer/cash contracts, and local disk-space health threshold tuning are documented deferrals, not release blockers. Run one clean-machine or VM installer smoke before distributing the tagged build to pilot users.
