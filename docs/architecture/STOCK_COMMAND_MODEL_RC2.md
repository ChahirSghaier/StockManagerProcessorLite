# Stock Command Model RC2

## Purpose

This document freezes the RC2 stock command model after the first three workflows have been wired through the canonical boundary.

## Commands

### StockEntryCommand
- `productId`
- `locationCode`
- `quantity`
- `unit`
- `reason`
- `sourceReference`

### StockExitCommand
- `productId`
- `locationCode`
- `quantity`
- `unit`
- `reason`
- `destinationReference`

### StockTransferCommand
- `productId`
- `sourceLocation`
- `destinationLocation`
- `quantity`
- `unit`
- `reason`

### StockAdjustmentCommand
- `productId`
- `locationCode`
- `quantityDelta`
- `reason`
- `reference`
- `authorizedBy`

## Canonical semantics

- `StockEntryCommand` increases the available quantity.
- `StockExitCommand` decreases the available quantity and requires sufficient stock availability.
- `StockTransferCommand` performs a single atomic business transaction with two ledger movements:
  - `TRANSFER_OUT`
  - `TRANSFER_IN`
- `StockAdjustmentCommand` is treated as a controlled correction workflow, not as a normal entry or exit.

## Freeze rule

Once the four command contracts are stabilized, the RC2 stock command family becomes the contract anchor for the next migration phase.
