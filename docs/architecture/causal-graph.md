# Causal Graph

## Graph Structure

```json
{
  "rootIntentKind": "PURCHASE_RECEIPT",
  "rootCorrelationId": "po-123",
  "nodes": [
    { "id": "intent-uuid", "type": "INTENT", "kind": "PURCHASE_RECEIPT", "metadata": {...} },
    { "id": "mv-001", "type": "MOVEMENT", "kind": "IN", "metadata": {...} }
  ],
  "edges": [
    { "from": "intent-uuid", "to": "mv-001", "relationship": "GENERATED" },
    { "from": "mv-001", "to": "mv-002", "relationship": "PRECEDES" }
  ]
}
```

## Edge Types

- **GENERATED**: From intent to the stock movement(s) it produced.
- **PRECEDES**: Between stock movements indicating causal ordering.

## Traversal Semantics

- BFS traversal starting from a root intent.
- Depth limit: 5 hops.
- Deduplication by node ID.
- Self-loops and cycles do not break traversal (visited set).

## Node Types

- `INTENT`: An intent log entry.
- `MOVEMENT`: A stock movement produced by an intent.

## Rendering (Frontend)

- 3-lane CSS grid: pre-state (PRECEDES-in), current (GENERATED), post-state (PRECEDES-out).
- GENERATED bridge nodes shown as intent pills with tone badges.
- Metadata panel extracted from graph node metadata (no client-side reconstruction).
