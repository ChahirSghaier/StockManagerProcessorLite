# SMP Lite RC2 Functional Completion Plan

**Purpose:** turn the RC1 technical baseline into a fully usable product by completing end-to-end business workflows.

**Planning only:** this document does not authorize feature implementation in RC1.

## Principle

RC1 is technically stable. RC2 should not be driven by architecture audits or endpoint counts. RC2 should be driven by complete user workflows:

```text
User goal -> visible entry point -> form/action -> validation -> persistence -> confirmation -> history/report
```

A workflow is not complete just because its page exists or its endpoint is covered. It is complete only when a real user can finish the business process without a dead button, missing screen, manual workaround, or ambiguous state.

## Workflow Status Snapshot

| Workflow | Current RC1 Status | RC2 Completion Target |
|---|---|---|
| Products | Stable | Keep frozen except defects; verify create/edit/detail/pricing/units/images/search. |
| Categories | Stable | Keep frozen except defects; verify assign/unassign and product filtering. |
| Suppliers | Partial | Add edit, delete/archive, search, detail, and supplier history if retained in SMP Lite. |
| Purchasing | Partial | Complete purchase order lifecycle, receiving validation, history, and product traceability. |
| Stock movements | Partial | Finish entry, exit, initialization, adjustment, transfer context, and movement detail UX. |
| Transfers | Partial | Complete create, confirm/execute, cancel, list, detail, and product-prefill paths. |
| Inventory | Partial | Complete session open, count, submit, review, approve, cancel/close, and discrepancy adjustment. |
| Reservations | Partial | Validate create, availability, consume, cancel, list, and detail flows. |
| Sales / Invoices | Stable core | Validate quote-to-sale-like flow, payment, return, receipt/document, and stock deduction. |
| POS / Cash | Partial | Complete cash opening, payments, cash movements, verification, close, and session audit. |
| Services | Partial | Complete service definition creation, service execution lifecycle, invoice linkage, and revenue view. |
| Dashboard | Partial | Complete cards/charts that are visible in Lite; hide or defer unavailable analytics. |
| Reports | Partial | Validate export criteria, generated files, receipt/document export, and error states. |
| Settings | Partial | Complete company, users, backup/restore, offline settings, printer/scanner/stamp configuration states. |

## Definition Of Done For Each Workflow

Each RC2 workflow must satisfy all of the following:

| Gate | Requirement |
|---|---|
| Entry point | The workflow is reachable from navigation or a contextual action. |
| No dead UI | No visible button is a no-op. Unsupported actions are hidden, disabled with reason, or documented as deferred. |
| CRUD/lifecycle | Required create, read, update, delete/archive, submit, cancel, approve, or close actions are complete. |
| Validation | Required fields, invalid states, and business constraints are handled before backend calls when practical. |
| Persistence | Data survives app restart and appears in the expected history/detail/report view. |
| Error state | Backend errors and offline/unavailable states are visible and recoverable. |
| Permissions | Admin/agent access matches the business responsibility. |
| Offline-first fit | Mutations either work with the offline queue or are explicitly online-only with clear UX. |
| Tests | Unit/integration coverage protects the main path and one failure path. |
| Smoke script | A manual acceptance path is documented and repeatable. |
| Happy Path | The workflow Happy Path is executed successfully end to end. |

## RC2.1 - Catalogue And Products

Goal: make catalogue management fully usable without leaving incomplete product actions.

Scope:

- Product list, search, filters, pagination, create, edit, detail, archive/delete.
- Category list, create, edit, delete/archive, assign/unassign products.
- Product pricing, unit hierarchy, image management, product audit/history.
- Contextual stock actions from product detail.

Happy Path:

1. Create a category.
2. Create a brand or brand attribute if brand management is retained for SMP Lite.
3. Create a product in that category.
4. Add a product image.
5. Define sale price, purchase price, tax, and margin-sensitive pricing fields.
6. Define product units and stock unit rules.
7. Define initial stock from the product context.
8. Edit the product and verify changes persist.
9. Disable/archive the product and verify it disappears from active selling flows.
10. Search for the product and consult its detail/history/audit views.

Exit criteria:

- No visible product/category action is unimplemented.
- Product context travels correctly into stock entry/exit/transfer workflows.
- Product detail reflects stock movements after refresh/restart.

## RC2.2 - Stock

Goal: make stock operations usable end to end for a small offline store.

Scope:

- Initial stock, stock entry, stock exit, and stock adjustment.
- Stock movement history and movement detail.
- Transfers: quick transfer, transfer order create, execute, cancel, list, detail.
- Inventory sessions: create/open, count, submit, review, approve, cancel/close.
- Reservations: create, availability check, consume, cancel, list, detail.
- Location selection and default-location behavior.

Happy Path:

1. Start with a product that has no stock.
2. Initialize stock in the default location.
3. Verify stock balance and stock movement history.
4. Add a stock entry.
5. Add a stock exit.
6. Transfer stock from one location to another.
7. Create a reservation and verify availability.
8. Consume or cancel the reservation.
9. Open an inventory session, count the product, submit, review, and approve.
10. Restart the application and verify balances, movements, transfer history, reservations, and inventory session state.

Exit criteria:

- All stock-changing workflows update both movement history and stock balance.
- Restarting the application preserves balances, sessions, and movement history.
- Location and unit handling is explicit and consistent.

## RC2.3 - Purchasing And Suppliers

Goal: complete procurement where it is part of SMP Lite, or explicitly remove it from Lite navigation.

Scope:

- Supplier search, create, edit, archive/delete, detail.
- Purchase order create, submit, approve, cancel, list, detail.
- Receiving against approved purchase orders.
- Receiving history and product purchase traceability.
- Linked purchase/sales references if retained.

Happy Path:

1. Create a supplier.
2. Search and open the supplier detail.
3. Edit supplier information.
4. Create a purchase order for an existing product.
5. Add purchase order lines with unit and quantity.
6. Submit the purchase order.
7. Approve the purchase order.
8. Receive one or more lines.
9. Verify stock balance increased in the expected location.
10. Open product or supplier history and verify the purchase/receiving trace is visible.

Exit criteria:

- Supplier lifecycle is not create-only.
- Receiving cannot create inconsistent stock or duplicate receipt lines.
- Purchase traceability is either visible or explicitly deferred/hidden.

## RC2.4 - POS, Sales, And Cash

Goal: complete the store counter workflow from sale to cash close.

Scope:

- Quick sale and invoice sale.
- Payment and partial payment behavior.
- Receipt/document generation.
- Returns/refunds where supported.
- Agent session open/current/history.
- Cash movements, cash verification, reconciliation, and close.
- Ticket printing contract decision.

Happy Path:

1. Open an agent cash session.
2. Start a quick sale or invoice sale.
3. Select a product with available stock.
4. Add line quantity, discount/tax context where applicable, and customer if needed.
5. Validate the sale.
6. Collect payment and verify invoice payment status.
7. Print or export the receipt/document according to the shipped printing contract.
8. Verify stock is deducted and movement history is created.
9. Record cash movement or cash verification if retained for RC2.
10. Close the cash session and verify session audit/history.

Exit criteria:

- Cash movement and reconciliation buttons are backed by real contracts or hidden.
- Payments, invoice status, stock deduction, and cash totals agree.
- Ticket printing is either fully supported or clearly configured as deferred.

## RC2.5 - Services

Goal: make service workflows coherent if services remain in SMP Lite.

Scope:

- Service definition create/list/detail/update/delete or admin-seeded-only decision.
- Service execution create/start/complete/cancel/delete.
- Link service execution to invoices.
- Optional service revenue summary/top/trend dashboard.

Happy Path:

1. Create or activate a service definition.
2. Search and open the service definition.
3. Create a service execution.
4. Start the service execution.
5. Attach the service execution to an invoice or customer context.
6. Complete the service execution.
7. Invoice the service.
8. Collect payment.
9. View service execution history by invoice/customer where available.
10. Verify service revenue/reporting if service analytics are retained for RC2.

Exit criteria:

- Service definition creation is either shipped or intentionally removed from UI expectations.
- Service execution state transitions are visible and reversible where allowed.
- Revenue analytics are either visible and correct or deferred cleanly.

## RC2.6 - Dashboard And Reports

Goal: ensure dashboards and reports reflect real persisted business data.

Scope:

- Main dashboard aggregate.
- Stock health, rotation, dead stock, ABC, profitability, recommendations.
- Invoice and product reports.
- Audit export.
- E-invoice compliance cards only if retained for Lite.
- Dashboard optimization settings only if retained for Lite.

Happy Path:

1. Create enough business data: product, stock, sale, payment, return, and inventory movement.
2. Open the main dashboard.
3. Verify sales, revenue, invoice, and stock summary cards.
4. Open stock health.
5. Verify rotation, dead stock, ABC, profitability, and product health cards that are visible in Lite.
6. Verify recommendations or hide them if the data contract is not shipped.
7. Open recent activity and settlement priorities.
8. Export invoice, product, and audit reports.
9. Restart the application and reopen the dashboard.
10. Verify dashboard data still matches persisted business data.

Exit criteria:

- Visible cards are backed by current backend data.
- Empty states are useful when no data exists.
- Optional analytics not shipped in Lite are hidden or documented as deferred.

## RC2.7 - Settings, Admin, And Operations

Goal: make the application manageable after installation.

Scope:

- Company settings.
- User management.
- License state.
- Backup and restore.
- Offline queue settings and recovery.
- Printer, scanner, and stamp settings.
- System health messages and disk-space severity tuning.

Happy Path:

1. Install the application on a clean profile.
2. Complete the setup wizard.
3. Configure company settings.
4. Create an admin or agent user.
5. Validate license status and machine identification.
6. Configure offline queue/settings.
7. Configure printer, scanner, and stamp settings or verify unsupported hardware states are clear.
8. Create a backup.
9. Restore the backup and restart the application.
10. Verify health, setup state, users, company settings, and business data after restore.

Exit criteria:

- Admin settings do not expose controls that cannot persist.
- Backup/restore remains safe for SQLite and restart recovery.
- Hardware settings show clear status when no hardware backend is available.

## Release Discipline

During RC2 functional completion:

- Work on one workflow at a time.
- Do not revive architecture refactors unless a workflow is blocked by a verified defect.
- Hide or defer incomplete actions instead of leaving visible no-ops.
- Preserve the SQLite migration model and offline-first constraints.
- Add business-flow tests before broadening technical audits.
- Keep endpoint, architecture, and store audits as regression checks, not as the main planning tool.

## RC2 Exit Criteria

RC2 can be considered functionally complete when:

- Every workflow in the status snapshot is either Complete or explicitly Deferred.
- All visible primary actions have working behavior.
- No user-facing workflow requires manual database edits, dev tools, or hidden routes.
- Fresh install and upgraded SQLite database both support the same workflows.
- Backend tests, frontend tests, build, and existing audits remain green.
- A clean-machine installer smoke validates the top five workflows: catalogue, stock, sale, cash close, backup/restore.
