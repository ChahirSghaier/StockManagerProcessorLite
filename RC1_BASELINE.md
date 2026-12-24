# SMP Lite RC1 Baseline

**Version target:** `v1.0.0-rc1`  
**Baseline date:** 2026-07-22  
**Decision state:** Ready to tag after release-closure commit

## Build Status

| Area | Status | Evidence |
|---|---|---|
| Angular production build | PASS | `npm run build`, 0 errors |
| Backend packaging | PASS | `mvnw -DskipTests package`, backend JAR produced |
| SQLite template DB generation | PASS | `npm run pack:init-db`, schema version 3, integrity OK |
| Packaged backend runtime smoke | PASS | Fresh, legacy, partial, and current SQLite databases start |

## Tests

| Suite | Result |
|---|---|
| Backend full suite | 818 passing, 0 failures, 0 errors, 12 skipped |
| SQLite migration tests | 21 passing |
| Frontend unit tests | 118/118 passing |
| Targeted stock-info regression tests | 32/32 passing |

## Audit Results

| Audit | Result |
|---|---|
| Enum verification | 14/14 matched |
| Signal Store contract | 18/18 stores conform |
| Architecture validation | 0 layer violations across 207 files |
| UX consistency | 92/92 pages pass |
| DTO audit | 61% coverage; remaining gaps classified as frontend projections, optional analytics, or Enterprise-only DTOs |
| Endpoint audit | 213/238 backend endpoints covered; no frontend-only calls without matching backend after RC1.8 alignment |

## Endpoint Coverage

The endpoint audit was hardened for Spring mappings without explicit path values, so the current denominator is larger than the earlier RC1 scanner.

The frontend API correspondence table is recorded in `MyStocky/docs/audit/FRONTEND_API_ALIGNMENT_RC1_8.md`.

| Category | Coverage | Classification |
|---|---:|---|
| Core | 178/190 (94%) | Remaining gaps are backend aliases, alternate projections, or unsurfaced screens |
| Optional | 19/22 (86%) | Service revenue dashboard deferred |
| Enterprise | 16/26 (62%) | Enterprise causal, explain, system-health, and intent graph utilities remain intentionally deferred |
| Total | 213/238 (89%) | Release acceptable with documented deferrals |

## SQLite Baseline

| Item | Baseline |
|---|---|
| Canonical schema | `MyStocky_backend/src/main/resources/schema.sql` |
| Runtime SQL init | Disabled; application-owned migration runner is authoritative |
| Latest schema version | 3 |
| Template database | `MyStocky/resources/smplite.db` generated from canonical schema |
| Integrity | `PRAGMA integrity_check = ok` |
| Upgrade behavior | Existing databases are upgraded in place without deleting `smplite.db` |

Validated scenarios:
- Fresh install creates schema V3 and starts.
- Legacy unversioned database migrates automatically.
- Partial V2 database repairs and upgrades.
- Current V3 database is idempotent no-op.
- Packaged JAR starts and persists setup, product, stock balance, and stock movement across restart.

## Known Deferred Work

- Thermal printer network backend is deferred; frontend no longer calls missing `/api/printers/*` endpoints.
- POS cash movement and cash reconciliation endpoints are deferred; frontend no longer calls missing daily-session cash routes.
- Service revenue analytics are optional and deferred.
- Advanced pricing analytics, causal graph utilities, and system health coverage endpoints are Enterprise-oriented.
- DTO audit gaps remain documented; most are projection models or Enterprise DTOs rather than release defects.

## Enterprise-Only Modules

- Causal query and graph exploration.
- Explain and decision analytics beyond core decision timeline.
- Pricing analytics summary/product/service dashboards.
- Advanced system health coverage endpoints.
- Intent graph, correlation, and count endpoints.

## Recommendation

**READY TO TAG**

RC1 is suitable for tag preparation. The core offline-first installation, SQLite upgrade path, stock persistence, frontend build, tests, and audits are reproducible. Optional and Enterprise items are documented deferrals, not release blockers. The only operational note is to run a clean-machine or VM installer smoke before distributing the build to pilot users.
