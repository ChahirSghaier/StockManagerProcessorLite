# RC1 Coverage Baseline

**Date:** 2026-07-22
**Audit:** Endpoint coverage 213/238 (89%)
**Architecture:** 207 frontend files, 0 violations - PASS
**Signal Store:** 18/18 stores conform - PASS
**DTO coverage:** 61%; remaining gaps are classified as projection, optional, or Enterprise DTOs

## Audit Coverage By Category

| Category | Covered | Total | Percent | Interpretation |
|---|---:|---:|---:|---|
| Core | 178 | 190 | 94% | Production-ready with documented backend-only gaps |
| Optional | 19 | 22 | 86% | Service revenue analytics deferred |
| Enterprise | 16 | 26 | 62% | Advanced capabilities intentionally deferred |
| Total | 213 | 238 | 89% | RC1 acceptable with documented deferrals |

## Frontend Alignment

No production frontend HTTP call remains pointed at a missing backend route.

The frontend uses Angular `HttpClient` through `ApiUrlService`; no Axios client is present in the RC1 frontend. The endpoint correspondence table is maintained in `FRONTEND_API_ALIGNMENT_RC1_8.md`.

## Backend-Only Gaps

The 25 missing rows reported by `npm run endpoint:audit` are backend-only endpoints not consumed by the RC1 frontend:

| Decision | Count | Reference |
|---|---:|---|
| Core RC2 candidates | 8 | `ENDPOINT_EXCEPTION_MATRIX_RC1.md` |
| Optional improvements | 7 | `ENDPOINT_EXCEPTION_MATRIX_RC1.md` |
| Enterprise deferrals | 10 | `ENDPOINT_EXCEPTION_MATRIX_RC1.md` |

These are not startup, routing, or frontend regression defects.

## CI Pipeline

```bash
npm run ci:audit
```

Current audited chain:

```text
enum:generate -> enum:verify -> dto:audit -> endpoint:audit -> arch:check -> ux:check
```

Current result:

| Check | Result |
|---|---|
| Enum verification | 14/14 matched |
| DTO audit | 61% coverage, classified |
| Endpoint audit | 213/238 covered, no frontend-only missing-backend calls |
| Architecture | 0 violations across 207 files |
| UX audit | 92/92 pass |

## Regression Validation

| Command | Result |
|---|---|
| `npx tsc -p tsconfig.spec.json --noEmit` | PASS |
| `npm run build` | PASS, 0 errors, 0 warnings |
| `npm test -- --watch=false --browsers=ChromeHeadless` | 118/118 SUCCESS |
