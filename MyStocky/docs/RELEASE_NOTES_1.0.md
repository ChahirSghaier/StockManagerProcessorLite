# SMP Lite 1.0.0 RC1 Release Notes

## Overview

SMP Lite 1.0.0 RC1 is the release-candidate baseline for the offline-first desktop inventory application. It combines Angular 17, Electron 29, Spring Boot, and embedded SQLite with application-owned schema evolution.

## RC1.8 Stabilization

### SQLite Bootstrap

- Canonical SQLite schema is now `MyStocky_backend/src/main/resources/schema.sql`.
- Runtime bootstrap uses a versioned SQLite migration runner instead of Spring SQL init.
- Latest schema version is `3`.
- Existing SQLite databases upgrade in place without deleting `smplite.db`.
- Packaging now generates `resources/smplite.db` from the same canonical schema and writes `database_version = 3`.

### SQLite Schema Evolution Hardened

- Added automatic migration handling for legacy `stock_balances` schemas.
- Existing installations missing `commercial_unit` are upgraded safely during startup without data loss.
- Fresh installations continue using the latest schema definition.
- Implementation uses `SQLiteSchemaSupport.columnExists()` via `DatabaseMetaData.getColumns()` to detect drift, then applies `ALTER TABLE ADD COLUMN` + index recreation.
- No external migration dependency (Flyway) required — aligns with offline-first, embedded SQLite constraints.
- Regression tests cover 3 scenarios: fresh install, unversioned legacy upgrade, versioned V2 upgrade — all validate column presence, index creation, and row data preservation.

Validated scenarios:
- Fresh database creates schema V3 and starts.
- Legacy unversioned database migrates automatically.
- Partial V2 database repairs and upgrades.
- Current V3 database starts as an idempotent no-op.
- Existing `smplite.db` with missing `commercial_unit` column upgrades without data loss.

### Inventory Consistency

- Stock adjustment now updates both stock movements and stock balances.
- Product stock read paths load required location associations outside the write transaction.
- Stock movement history loads source and destination locations safely.

### Frontend API Alignment

- Removed frontend calls to missing `/api/printers/*` thermal printer endpoints; hardware printing remains deferred.
- Removed frontend calls to missing POS cash movement and cash reconciliation endpoints; those contracts remain deferred.
- Removed stock-info calls to legacy dashboard analytics endpoints that are not exposed by the backend.
- Aligned intent and causal endpoints with current Spring controllers.
- Hardened endpoint audit detection for Spring mappings without explicit path values.

## Quality Gates

| Gate | Result |
|---|---|
| Angular production build | PASS, 0 errors |
| Frontend tests | 118/118 passing |
| Backend tests | 851 passing, 0 failures, 0 errors, 25 skipped |
| SQLite migration tests | 3 passing |
| Signal Store audit | 18/18 stores conform |
| Architecture audit | 0 layer violations |
| UX audit | 92/92 pages pass |
| Endpoint audit | 213/238 covered, no frontend-only missing-backend calls |
| DTO audit | 61%, classified gaps |

## Endpoint Coverage

| Category | Coverage |
|---|---:|
| Core | 178/190 (94%) |
| Optional | 19/22 (86%) |
| Enterprise | 16/26 (62%) |
| Total | 213/238 (89%) |

Remaining endpoint gaps are backend-only routes or documented deferrals. They are not hidden findings.

## Known Limitations

- Thermal printer backend support is deferred.
- POS cash movement and cash reconciliation endpoints are deferred.
- Service revenue and some dashboard analytics are optional RC2 work.
- Enterprise causal, explain, pricing analytics, and advanced health coverage remain outside RC1 core.
- DTO audit gaps remain for frontend projections and Enterprise-only DTOs.
- A local health status of `DEGRADED` can be reported when disk space is below the watchdog threshold; this does not indicate a database or startup failure.

## Upgrading

Existing SQLite databases are upgraded automatically at startup. Users must not delete `smplite.db` to upgrade.

## Release Documents

- `RC1_BASELINE.md`
- `RC2_BACKLOG.md`
- `MyStocky/validation/RELEASE_REPORT.md`
- `MyStocky/docs/release/RC1_INSTALLATION_REPORT.md`
- `MyStocky/docs/release/RC1_REGRESSION_REPORT.md`
