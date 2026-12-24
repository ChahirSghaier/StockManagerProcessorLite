# RC1 Regression Report

**Status:** PASS
**Validation date:** 2026-07-22

| Check | Result | Notes |
|---|---|---|
| `npx tsc -p tsconfig.spec.json --noEmit` | PASS | Test TypeScript compilation completed with no errors. |
| `npm run build` | PASS | Angular production build completed with 0 errors and 0 warnings. |
| `npm test -- --watch=false --browsers=ChromeHeadless` | PASS | 118/118 SUCCESS. |
| `npm run ci:audit` | PASS | Endpoint audit 213/238 (89%), CORE 178/190 (94%), no frontend-only missing-backend calls, Architecture 0 violations across 207 files, DTO 61%. |
| Backend full suite | PASS | 818 tests passing, 0 failures, 0 errors, 12 skipped. |
| SQLite migration validation | PASS | Fresh, legacy, partial, and current SQLite databases validated against schema version 3. |
| Packaging validation | PASS | Backend JAR produced; packaged SQLite template generated from canonical `schema.sql` and passed integrity checks. |

## Notes

- Remaining endpoint gaps are backend-only deferrals documented in `docs/audit/ENDPOINT_EXCEPTION_MATRIX_RC1.md`.
- Frontend API alignment details are documented in `docs/audit/FRONTEND_API_ALIGNMENT_RC1_8.md`.
- Local health may report DEGRADED on machines with disk space below the configured watchdog threshold; this is an operational warning, not a failed bootstrap.
