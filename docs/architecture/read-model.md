# Read Model

## Backend Read Endpoints

| Endpoint | Purpose |
|---|---|
| `GET /api/admin/intents/recent` | Recent intents (paginated) |
| `GET /api/admin/intents/{id}` | Single intent detail |
| `GET /api/admin/intents/{id}/graph` | Causal graph for an intent |
| `GET /api/admin/intents/by-kind/{kind}` | Intents filtered by kind |
| `GET /api/admin/intents/counts` | Count per intent kind |
| `GET /api/admin/system/health/causal` | Causal integrity health report |
| `GET /api/admin/system/health/coverage` | Intent coverage report with 3 metrics |

## Frontend Projections

The frontend renders backend projections directly:

- **Causal Timeline**: `GET /api/admin/intents/recent` → list of intent cards.
- **Causal Graph**: `GET /api/admin/intents/{id}/graph` → `GraphRendererComponent` with 3-lane grid.
- **Operational Inbox**: `GET /api/admin/intents/recent` → enriched inbox with movement counts, closure warnings.
- **Coverage Report**: `GET /api/admin/system/health/coverage` → coverage matrix with 3-metric summary.

## Contract

- The frontend MUST NOT reconstruct, infer, or compute causal relationships.
- The frontend MUST NOT compute coverage metrics—the backend is the single source of truth.
- All graph rendering is a 1:1 projection of the backend `CausalGraph` response.
