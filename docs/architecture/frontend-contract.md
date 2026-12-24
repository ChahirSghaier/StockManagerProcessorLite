# Frontend Contract

## Mutation Architecture

```
UI Component
    ↓ dispatch
IntentRouter.execute(intent)
    ↓ route
IntentExecutor (stateless, one per kind)
    ↓ emit
IntentTracer (in-memory buffer, 1000 entries)
    ↓ dual-write
POST /api/admin/intents (backend)
```

## Rules

1. **No UI component may call `HttpClient`, `fetch`, or any HTTP library directly.**
   - All reads go through typed repositories.
   - All writes go through `IntentRouter`.

2. **No UI component may compute a stock movement directly.**
   - Components emit business intents, not stock verbs.

3. **No UI component may inject endpoint URLs.**

4. **The view layer is always a projection of backend state.**
   - The causal graph renderer displays the backend `CausalGraph` as-is.
   - No client-side causal inference or graph reconstruction.

## Read Model

- Frontend reads are projections (read models).
- Repositories are read-only (no save/update/delete methods for business operations).
- The `IntentReadRepository` reads from the backend `GET /api/admin/intents` API.
- Fallback to the in-memory `IntentTracer` buffer if the backend is unavailable.

## Allowed Repositories

| Repository | Purpose |
|---|---|
| `IntentReadRepository` | Read intents from backend |
| `StockRepository` | Read stock data (no writes) |
| `ProductRepository` | Read product catalog |
| `InvoiceRepository` | Read invoice data |
| ... | All read-only |
