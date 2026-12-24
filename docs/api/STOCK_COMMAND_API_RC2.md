# Stock Command API RC2

## Freeze scope

The Stock RC2 command surface is now frozen for the current migration phase. The public HTTP contract for these workflows must remain stable until Invoice/POS migration has been completed.

## Endpoints

### POST /api/stock/entry

Request contract:
- `StockEntryRequest`

Purpose:
- create a stock entry ledger movement
- update the balance projection
- publish a `StockChangedEvent`

### POST /api/stock/exit

Request contract:
- `StockExitRequest`

Purpose:
- create a negative stock movement
- validate availability before mutation
- update the balance projection
- publish a `StockChangedEvent`

### POST /api/stock/transfer

Request contract:
- `StockTransferRequest`

Purpose:
- create a source and destination ledger pair in one atomic workflow
- update both balance projections in one transaction
- publish a `StockChangedEvent`

### POST /api/stock/adjustment

Request contract:
- `StockAdjustmentRequest`

Purpose:
- apply a controlled correction to stock
- create `ADJUSTMENT_IN` or `ADJUSTMENT_OUT` ledger entries
- update the balance projection
- publish a `StockChangedEvent`

## Freeze rule

Any change to the stock command API must be evaluated as a domain contract change and must be documented before implementation.
