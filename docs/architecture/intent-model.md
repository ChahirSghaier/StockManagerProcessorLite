# Intent Model

## IntentKind Registry

Intent kinds are strings (not enum). The registry is maintained in `IntentCoverageService.KNOWN_KINDS`.

### Business intents (generate stock movements)

| Kind | OriginType | Controller |
|---|---|---|
| PURCHASE_RECEIPT | PURCHASE | ReceivingController |
| SALES_FULFILLMENT | SALE | SalesOrderController, FactureController |
| SALES_CANCELLATION | SALES_CANCELLATION | FactureController |
| TRANSFER_EXECUTION | TRANSFER | TransferController |
| RETURN_EXECUTION | RETURN | ReturnController |
| MANUAL_ADJUSTMENT | MANUAL | ProduitController, AdminReconciliationController |
| RECONCILIATION_EXECUTED | MANUAL | AdminReconciliationController |

### Operational intents (no movements)

| Kind | Category | Controller |
|---|---|---|
| SESSION_OPENED | OPERATIONAL | InventorySessionController |
| SESSION_CLOSED | OPERATIONAL | InventorySessionController |
| SESSION_RECONCILIATION | OPERATIONAL | InventorySessionController |
| PURCHASE_ORDER_CREATED | OPERATIONAL | PurchaseOrderController |
| PURCHASE_ORDER_SUBMITTED | OPERATIONAL | PurchaseOrderController |
| PURCHASE_ORDER_APPROVED | OPERATIONAL | PurchaseOrderController |
| PURCHASE_ORDER_CANCELLED | OPERATIONAL | PurchaseOrderController |
| SUPPLIER_CREATED | OPERATIONAL | SupplierController |
| SUPPLIER_UPDATED | OPERATIONAL | SupplierController |
| SUPPLIER_ACTIVATED | OPERATIONAL | SupplierController |
| SUPPLIER_DEACTIVATED | OPERATIONAL | SupplierController |

## Contract

- Every controller mutation must call `intentLogService.recordIntent()`.
- The intent kind, correlationId, source, userId, payload, result, success flag, and duration must be recorded.
- Business intents must produce stock movements via their OriginType.
- Operational intents must NOT produce stock movements.
