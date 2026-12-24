# Controller Contract

## Rules

1. **Every controller that performs a business mutation MUST have `IntentLogService` injected.**
   - Exception: read-only endpoints (GET, search, list) do not need it.
   - Exception: administrative-only endpoints that do not affect stock or business state.

2. **Controllers MUST NOT compute causality, build edges, mutate the graph, or infer relationships.**
   - Controllers emit intents only. The `IntentLogService` handles causal edge building.

3. **Controllers MUST NOT call `StockWriteService` or `JpaStockMovementRepository` directly.**
   - Stock mutations go through domain services → ACL adapters → `InventoryApplicationService`.

4. **Controllers MUST use `CurrentUserProvider` for the acting user's identity.**

5. **Controllers MUST use `@PreAuthorize("hasRole('ADMIN')")` or `"hasRole('AGENT')"` as appropriate.**

## Intent Recording Pattern

```java
long start = System.currentTimeMillis();
// ... perform the operation ...
long durationMs = System.currentTimeMillis() - start;
String userId = currentUserProvider.getCurrentUserId();
intentLogService.recordIntent(
    "INTENT_KIND",          // kind
    correlationId,          // correlationId (business entity ID)
    "BACKEND_CONTROLLER",   // source
    userId,                 // userId
    warehouseCode,          // warehouseCode (or "")
    "{...}",                // requestPayload (JSON)
    "{...}",                // resultPayload (JSON)
    true,                   // success
    durationMs              // durationMs
);
```

## Frontend Contract

1. **Pages MUST NOT inject `HttpClient` directly.**
   - All API calls go through typed repositories.

2. **Pages MUST NOT use `StockRepository` or similar write-capable repositories for mutations.**
   - All mutations go through `IntentRouter`.

3. **Components MUST NOT contain business branching logic.**
   - Business rules live in backend services.

4. **The only mutation entry point in the frontend is `IntentRouter`.**
   - Pages dispatch intents via `IntentRouter.execute()`.
