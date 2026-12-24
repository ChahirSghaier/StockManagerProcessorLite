# API Contract — Stock Workflows (RC2.0)

**Status**: ✅ Verrouillé jusqu'à la fin de RC2  
**Last Updated**: 2026-07-23  
**Audience**: Frontend + Backend

---

## Overview

5 endpoints centralisés pour les workflows de stock. Réutilisables par :
- Initialisation de stock
- Entrée de stock
- Sortie de stock
- Transfert entre emplacements
- Achat/Vente/Service

Chaque endpoint suit le même pattern :
- ✅ DTO Request/Response standardisés
- ✅ Codes d'erreur uniformes
- ✅ Permissions claires
- ✅ Intent Logging systématique
- ✅ Gestion des confirmations dialogues

---

## 1. POST `/api/stock/initialize`

### Purpose
Initialiser le stock d'un produit dans un emplacement. **ADMIN/MANAGER only**.

### Frontend Behavior
- Display confirmation dialog before submitting
- Show: product name, location, quantity, unit
- User must confirm via button click

### Request

```json
{
  "productId": "PROD-001",
  "locationCode": "LOC-WAREHOUSE",
  "quantity": 100.0,
  "unit": "BOX",
  "reason": "Initial stock setup",
  "notes": "Optional notes"
}
```

### Request DTO
```java
public record StockInitializeRequest(
    String productId,
    String locationCode,
    double quantity,
    String unit,
    String reason,
    String notes
) {}
```

### Response (201 Created)

```json
{
  "success": true,
  "requestId": "REQ-a1b2c3d4",
  "movementId": "MOV-001",
  "productId": "PROD-001",
  "locationCode": "LOC-WAREHOUSE",
  "quantity": 100.0,
  "unit": "BOX",
  "balance": {
    "previousBalance": 0.0,
    "newBalance": 100.0,
    "version": 1
  },
  "timestamp": "2026-07-23T10:30:45Z",
  "executedBy": "user@example.com",
  "intentLogId": "INTENT-001"
}
```

### Response DTO
```java
public record StockInitializeResponse(
    boolean success,
    String requestId,
    String movementId,
    String productId,
    String locationCode,
    double quantity,
    String unit,
    BalanceInfo balance,
    String timestamp,
    String executedBy,
    String intentLogId
) {}

public record BalanceInfo(
    double previousBalance,
    double newBalance,
    long version  // For optimistic locking
) {}
```

### Error Responses

| Code | Scenario | Example |
|------|----------|---------|
| 400 | Invalid quantity (≤ 0) | `{"error": "Quantity must be positive", "field": "quantity"}` |
| 400 | Unknown product | `{"error": "Product not found", "productId": "PROD-001"}` |
| 400 | Unknown location | `{"error": "Location not found", "locationCode": "LOC-INVALID"}` |
| 400 | Stock already initialized | `{"error": "Stock already exists", "currentBalance": 50.0}` |
| 409 | Concurrent modification | `{"error": "Conflict: stock modified by another user"}` |
| 422 | Invalid unit | `{"error": "Unit not supported", "unit": "INVALID"}` |
| 500 | Database error | `{"error": "Internal error", "details": "..."}` |

### Permissions
- Required: `ROLE_ADMIN` or `ROLE_MANAGER`
- Implicit: Current user is captured from security context

### Intent Logging
```
recordIntent(
    "STOCK_INITIALIZE",
    productId + ":" + locationCode,
    "REST_API",
    currentUserId,
    locationCode,
    "{...inputData}",
    "{...resultData}",
    success,
    durationMs
)
```

### Additional Rules
- ✅ Only works if stock balance = 0 (prevents overwrite)
- ✅ Movement created with type `INITIALIZATION`
- ✅ Balance updated atomically
- ✅ Intent logged regardless of outcome

---

## 2. POST `/api/stock/entry`

### Purpose
Ajouter du stock au-dessus de l'existant (entrée).

### Request

```json
{
  "productId": "PROD-001",
  "locationCode": "LOC-WAREHOUSE",
  "quantity": 50.0,
  "unit": "BOX",
  "reason": "PURCHASE",
  "sourceReference": "PO-12345",
  "notes": "Delivery from supplier"
}
```

### Request DTO
```java
public record StockEntryRequest(
    String productId,
    String locationCode,
    double quantity,
    String unit,
    String reason,          // PURCHASE, RETURN, ADJUSTMENT
    String sourceReference, // PO-123, INV-456, etc.
    String notes
) {}
```

### Response (201 Created)

```json
{
  "success": true,
  "movementId": "MOV-002",
  "productId": "PROD-001",
  "locationCode": "LOC-WAREHOUSE",
  "quantity": 50.0,
  "unit": "BOX",
  "previousBalance": 100.0,
  "newBalance": 150.0,
  "reason": "PURCHASE",
  "sourceReference": "PO-12345",
  "timestamp": "2026-07-23T11:00:00Z",
  "executedBy": "user@example.com",
  "intentLogId": "INTENT-002"
}
```

### Response DTO
```java
public record StockEntryResponse(
    boolean success,
    String movementId,
    String productId,
    String locationCode,
    double quantity,
    String unit,
    double previousBalance,
    double newBalance,
    String reason,
    String sourceReference,
    String timestamp,
    String executedBy,
    String intentLogId
) {}
```

### Error Responses

| Code | Scenario | Example |
|------|----------|---------|
| 400 | Invalid quantity | `{"error": "Quantity must be positive"}` |
| 400 | Unknown product | `{"error": "Product not found", "productId": "..."}` |
| 400 | Unknown location | `{"error": "Location not found"}` |
| 400 | Invalid reason | `{"error": "Reason must be one of: PURCHASE, RETURN, ADJUSTMENT"}` |
| 404 | Stock not initialized | `{"error": "No stock found for this product in location"}` |
| 409 | Concurrent modification | `{"error": "Conflict: concurrent modification"}` |
| 422 | Invalid unit | `{"error": "Unit mismatch", "expected": "BOX", "provided": "..."}` |
| 500 | Database error | `{"error": "Internal error"}` |

### Permissions
- Required: `ROLE_ADMIN`, `ROLE_MANAGER`, or `ROLE_AGENT`
- Implicit: Current user captured

### Intent Logging
```
recordIntent(
    "STOCK_ENTRY",
    productId + ":" + locationCode,
    "REST_API",
    currentUserId,
    locationCode,
    "{...inputData}",
    "{...resultData}",
    success,
    durationMs
)
```

### Additional Rules
- ✅ Stock must be initialized first
- ✅ Movement created with type `ENTRY`
- ✅ Can be called multiple times
- ✅ Unit must match initialized unit

---

## 3. POST `/api/stock/exit`

### Purpose
Retirer du stock (sortie).

### Request

```json
{
  "productId": "PROD-001",
  "locationCode": "LOC-WAREHOUSE",
  "quantity": 30.0,
  "unit": "BOX",
  "reason": "SALE",
  "destinationReference": "INV-98765",
  "notes": "Sold to customer ABC"
}
```

### Request DTO
```java
public record StockExitRequest(
    String productId,
    String locationCode,
    double quantity,
    String unit,
    String reason,               // SALE, RETURN, ADJUSTMENT, DAMAGE
    String destinationReference, // INV-123, RMA-456
    String notes
) {}
```

### Response (201 Created)

```json
{
  "success": true,
  "movementId": "MOV-003",
  "productId": "PROD-001",
  "locationCode": "LOC-WAREHOUSE",
  "quantity": 30.0,
  "unit": "BOX",
  "previousBalance": 150.0,
  "newBalance": 120.0,
  "reason": "SALE",
  "destinationReference": "INV-98765",
  "timestamp": "2026-07-23T12:00:00Z",
  "executedBy": "user@example.com",
  "intentLogId": "INTENT-003"
}
```

### Response DTO
```java
public record StockExitResponse(
    boolean success,
    String movementId,
    String productId,
    String locationCode,
    double quantity,
    String unit,
    double previousBalance,
    double newBalance,
    String reason,
    String destinationReference,
    String timestamp,
    String executedBy,
    String intentLogId
) {}
```

### Error Responses

| Code | Scenario | Example |
|------|----------|---------|
| 400 | Invalid quantity | `{"error": "Quantity must be positive"}` |
| 400 | Insufficient stock | `{"error": "Insufficient stock", "available": 50.0, "requested": 100.0}` |
| 400 | Unknown product | `{"error": "Product not found"}` |
| 400 | Unknown location | `{"error": "Location not found"}` |
| 400 | Invalid reason | `{"error": "Reason must be one of: SALE, RETURN, ADJUSTMENT, DAMAGE"}` |
| 404 | Stock not initialized | `{"error": "No stock found"}` |
| 409 | Concurrent modification | `{"error": "Conflict"}` |
| 422 | Invalid unit | `{"error": "Unit mismatch"}` |
| 500 | Database error | `{"error": "Internal error"}` |

### Permissions
- Required: `ROLE_ADMIN`, `ROLE_MANAGER`, or `ROLE_AGENT`
- Implicit: Current user captured

### Intent Logging
```
recordIntent(
    "STOCK_EXIT",
    productId + ":" + locationCode,
    "REST_API",
    currentUserId,
    locationCode,
    "{...inputData}",
    "{...resultData}",
    success,
    durationMs
)
```

### Additional Rules
- ✅ Cannot exceed available balance
- ✅ Movement created with type `EXIT`
- ✅ Unit must match
- ✅ Fails if insufficient stock (no partial execution)

---

## 4. POST `/api/stock/transfer`

### Purpose
Transférer du stock d'une localisation à une autre.

### Request

```json
{
  "productId": "PROD-001",
  "sourceLocation": "LOC-WAREHOUSE",
  "destinationLocation": "LOC-SHOP",
  "quantity": 25.0,
  "unit": "BOX",
  "reason": "INTER_LOCATION_TRANSFER",
  "notes": "Weekly replenishment"
}
```

### Request DTO
```java
public record StockTransferRequest(
    String productId,
    String sourceLocation,
    String destinationLocation,
    double quantity,
    String unit,
    String reason,
    String notes
) {}
```

### Response (201 Created)

```json
{
  "success": true,
  "transferId": "TRF-001",
  "outMovementId": "MOV-004",
  "inMovementId": "MOV-005",
  "productId": "PROD-001",
  "sourceLocation": "LOC-WAREHOUSE",
  "destinationLocation": "LOC-SHOP",
  "quantity": 25.0,
  "unit": "BOX",
  "sourceBalanceBefore": 120.0,
  "sourceBalanceAfter": 95.0,
  "destBalanceBefore": 0.0,
  "destBalanceAfter": 25.0,
  "timestamp": "2026-07-23T13:00:00Z",
  "executedBy": "user@example.com",
  "intentLogId": "INTENT-004"
}
```

### Response DTO
```java
public record StockTransferResponse(
    boolean success,
    String transferId,
    String outMovementId,
    String inMovementId,
    String productId,
    String sourceLocation,
    String destinationLocation,
    double quantity,
    String unit,
    double sourceBalanceBefore,
    double sourceBalanceAfter,
    double destBalanceBefore,
    double destBalanceAfter,
    String timestamp,
    String executedBy,
    String intentLogId
) {}
```

### Error Responses

| Code | Scenario | Example |
|------|----------|---------|
| 400 | Same source and destination | `{"error": "Source and destination must differ"}` |
| 400 | Invalid quantity | `{"error": "Quantity must be positive"}` |
| 400 | Insufficient stock at source | `{"error": "Insufficient stock", "available": 10.0, "requested": 25.0}` |
| 400 | Unknown product | `{"error": "Product not found"}` |
| 400 | Unknown source location | `{"error": "Source location not found"}` |
| 400 | Unknown destination location | `{"error": "Destination location not found"}` |
| 404 | Stock not initialized | `{"error": "Stock not initialized at source"}` |
| 409 | Concurrent modification | `{"error": "Conflict"}` |
| 422 | Invalid unit | `{"error": "Unit mismatch"}` |
| 500 | Database error | `{"error": "Internal error"}` |

### Permissions
- Required: `ROLE_ADMIN` or `ROLE_MANAGER`
- Implicit: Current user captured

### Intent Logging
```
recordIntent(
    "STOCK_TRANSFER",
    productId + ":" + sourceLocation + "->" + destinationLocation,
    "REST_API",
    currentUserId,
    sourceLocation,
    "{...inputData}",
    "{...resultData}",
    success,
    durationMs
)
```

### Additional Rules
- ✅ Two movements created: OUT + IN
- ✅ Must check both locations exist
- ✅ Atomic transaction (all or nothing)
- ✅ If destination stock not initialized, create it first
- ✅ Unit must match at both locations

---

## 5. GET `/api/stock/history`

### Purpose
Récupérer l'historique des mouvements de stock pour un produit/location.

### Query Parameters

```
?productId=PROD-001
&locationCode=LOC-WAREHOUSE
&startDate=2026-01-01
&endDate=2026-07-23
&reason=SALE,PURCHASE
&limit=100
&offset=0
```

### Request Query Parameters
```java
// Optional parameters
String productId;
String locationCode;
LocalDate startDate;
LocalDate endDate;
String reason;      // Comma-separated: SALE, PURCHASE, RETURN, ADJUSTMENT
int limit;          // Default: 50, Max: 500
int offset;         // Default: 0
```

### Response (200 OK)

```json
{
  "success": true,
  "total": 25,
  "limit": 100,
  "offset": 0,
  "movements": [
    {
      "movementId": "MOV-001",
      "productId": "PROD-001",
      "locationCode": "LOC-WAREHOUSE",
      "type": "INITIALIZATION",
      "quantity": 100.0,
      "unit": "BOX",
      "balanceBefore": 0.0,
      "balanceAfter": 100.0,
      "reason": "Initial stock setup",
      "reference": null,
      "notes": "Optional notes",
      "timestamp": "2026-07-23T10:30:45Z",
      "executedBy": "admin@example.com"
    },
    {
      "movementId": "MOV-002",
      "productId": "PROD-001",
      "locationCode": "LOC-WAREHOUSE",
      "type": "ENTRY",
      "quantity": 50.0,
      "unit": "BOX",
      "balanceBefore": 100.0,
      "balanceAfter": 150.0,
      "reason": "PURCHASE",
      "reference": "PO-12345",
      "notes": "Delivery from supplier",
      "timestamp": "2026-07-23T11:00:00Z",
      "executedBy": "manager@example.com"
    }
  ]
}
```

### Response DTO
```java
public record StockHistoryResponse(
    boolean success,
    int total,
    int limit,
    int offset,
    List<MovementHistory> movements
) {}

public record MovementHistory(
    String movementId,
    String productId,
    String locationCode,
    String type,              // INITIALIZATION, ENTRY, EXIT, TRANSFER_OUT, TRANSFER_IN
    double quantity,
    String unit,
    double balanceBefore,
    double balanceAfter,
    String reason,
    String reference,
    String notes,
    String timestamp,
    String executedBy
) {}
```

### Error Responses

| Code | Scenario | Example |
|------|----------|---------|
| 400 | No filter provided | `{"error": "At least one filter required: productId or locationCode"}` |
| 400 | Invalid date range | `{"error": "startDate must be before endDate"}` |
| 400 | Invalid limit | `{"error": "Limit must be between 1 and 500"}` |
| 400 | Unknown product | `{"error": "Product not found"}` |
| 400 | Unknown location | `{"error": "Location not found"}` |
| 500 | Database error | `{"error": "Internal error"}` |

### Permissions
- Required: `ROLE_ADMIN`, `ROLE_MANAGER`, or `ROLE_AGENT`
- Implicit: Current user captured
- Optional filtering by user's assigned location(s)

### Intent Logging
```
recordIntent(
    "STOCK_HISTORY_QUERY",
    productId + ":" + locationCode,
    "REST_API",
    currentUserId,
    locationCode,
    "{...filters}",
    "{...resultMetadata}",
    true,
    durationMs
)
```

### Additional Rules
- ✅ Default pagination: 50 items
- ✅ Max pagination: 500 items
- ✅ At least one filter required (productId OR locationCode)
- ✅ Sorted by timestamp DESC
- ✅ Returns total count for pagination

---

## Response Structure Standard

All responses follow this pattern:

```json
{
  "success": boolean,
  "error": "Optional error message",
  "details": "Optional detailed explanation",
  "timestamp": "ISO-8601 timestamp"
}
```

### HTTP Status Codes

| Code | Meaning |
|------|---------|
| 201 | Resource created successfully (POST operations) |
| 200 | Operation successful (GET operations) |
| 400 | Bad request (validation error) |
| 401 | Unauthorized (no auth token) |
| 403 | Forbidden (insufficient permissions) |
| 404 | Resource not found |
| 409 | Conflict (concurrent modification) |
| 422 | Unprocessable entity (semantic error) |
| 500 | Internal server error |

---

## Authentication & Authorization

### Headers Required

```
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json
```

### Role-Based Access

| Endpoint | ADMIN | MANAGER | AGENT |
|----------|:-----:|:-------:|:-----:|
| POST /api/stock/initialize | ✅ | ✅ | ❌ |
| POST /api/stock/entry | ✅ | ✅ | ✅ |
| POST /api/stock/exit | ✅ | ✅ | ✅ |
| POST /api/stock/transfer | ✅ | ✅ | ❌ |
| GET /api/stock/history | ✅ | ✅ | ✅ |

---

## Intent Logging Pattern

Every endpoint must record an Intent Log:

```java
intentLogService.recordIntent(
    intentType,           // STOCK_INITIALIZE, STOCK_ENTRY, etc.
    correlationId,        // productId:locationCode
    "REST_API",           // Source
    currentUserId,        // Actor
    locationCode,         // Entity location
    inputPayload,         // JSON string of request
    outputPayload,        // JSON string of response
    success,              // boolean
    durationMs            // Execution time
);
```

---

## Validation Rules

### Common Rules

- ✅ All quantities must be > 0
- ✅ All IDs must be non-empty strings
- ✅ All units must be valid (predefined list)
- ✅ Timestamps must be ISO-8601
- ✅ No concurrent modifications (optimistic locking with version)
- ✅ All operations are atomic (ACID)

### Product Rules
- ✅ Must exist in product catalog
- ✅ Must have valid unit hierarchy

### Location Rules
- ✅ Must exist in location registry
- ✅ Must be active (not archived)
- ✅ User must have access permission

---

## Error Handling

### Validation Error Example

```json
{
  "success": false,
  "error": "Validation failed",
  "details": "Quantity must be positive",
  "field": "quantity",
  "value": -10,
  "timestamp": "2026-07-23T10:30:45Z"
}
```

### Business Rule Error Example

```json
{
  "success": false,
  "error": "Business rule violation",
  "details": "Insufficient stock",
  "available": 50.0,
  "requested": 100.0,
  "timestamp": "2026-07-23T10:30:45Z"
}
```

---

## Testing Checklist

Before RC2 release, verify:

- [ ] All 5 endpoints respond with correct HTTP status
- [ ] All DTOs match contract exactly
- [ ] All error codes returned as documented
- [ ] All permissions enforced correctly
- [ ] All Intent Logs recorded correctly
- [ ] Concurrent modifications handled properly
- [ ] Atomic transactions verified
- [ ] Unit conversions work correctly
- [ ] Balance calculations accurate
- [ ] Timestamp formatting consistent
- [ ] Pagination works correctly (history endpoint)
- [ ] All validations triggered properly

---

## Implementation Timeline

| Phase | Task | Duration |
|-------|------|----------|
| 1 | Create controllers + DTOs | 2-3 hours |
| 2 | Implement business logic | 4-6 hours |
| 3 | Add Intent Logging | 1-2 hours |
| 4 | Write tests | 3-4 hours |
| 5 | Integration testing | 2-3 hours |
| **Total** | | **12-18 hours** |

---

## Notes

- **Immutable**: This contract does not change until after RC2 release
- **Frontend-Driven**: Frontend must not call any other endpoints for stock operations
- **Centralized**: All stock logic goes through these 5 endpoints
- **Auditable**: Every operation logged and traceable
