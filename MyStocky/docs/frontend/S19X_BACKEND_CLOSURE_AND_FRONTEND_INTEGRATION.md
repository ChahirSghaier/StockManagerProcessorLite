# S19.x — Backend Closure and Frontend Integration

**Audit date:** 2026-10-08
**Scope:** read-only comparison of the current Angular/Electron worktree at `MyStocky` with the current Spring backend at `MyStocky_backend`. No frontend or backend workflow code was changed for this audit. Existing worktree changes were left untouched.

## Verdict

- **Backend:** stabilized baseline for the slices listed below; not a global S19.4/S19.x PASS.
- **Frontend integration:** phase started; this document is the initial integration matrix and gap list.
- **S16 Location / S17 Packaging-Stock:** locked baselines; no change proposed.
- **S18 Forms/UX:** baseline to preserve; browser-level authenticated regression has not been run.
- **Money:** target ratified; precision gate remains **FAIL / BLOCKING** until the operational API-to-JPA-to-SQLite path is exact.
- **Runtime:** authenticated browser validation remains pending.

## Backend Closure Report

Statuses below preserve the previously accepted slice verdicts; they are not a fresh rerun of every historical suite.

| Domaine | État | Blocking ? | Preuve / limite |
|---|---|---:|---|
| S16 Location | PASS / LOCKED | Non | `LocationUsagePolicy`, hierarchy and location-path baselines remain authoritative. |
| S17 Packaging / Stock | PASS / LOCKED | Non | Canonical conversion and `(product, location)` identity remain unchanged. |
| S18 Forms contract | Baseline locked | Non | Preserve shared form, validation, selector, error and responsive contracts; no browser regression run in this audit. |
| Product / Pricing pilot | PASS technique | Non, sauf Money | Phase 5 accepted; Money persistence is a separate gate; authenticated browser runtime remains open. |
| Procurement create / receive | PASS ciblé | Non for current frontend audit | Create and receiving cuts accepted; Supplier and remaining PO transitions still need writer classification/cutover. |
| Inventory vertical | PASS ciblé | Non for current frontend audit | Phase 7 accepted; do not reopen S16/S17. Legacy stock gateway/facade work remains separately open. |
| Sales create / edit / lines / validate / cancel | PASS ciblé | No | Accepted slices; keep the VENTE/ACHAT behavior distinctions. |
| Sales global discount | PARTIAL | No for browsing; yes for claiming end-to-end close | Frontend calls it; the previously recorded HTTP + real SQLite/auth proof is incomplete. |
| Payment simple / batch | PASS backend | No | Backend slices accepted. Current Angular repository exposes simple payment only; batch UI integration is absent. |
| Refund | PASS backend | No | Refund remains financial-only, with no stock movement. Current Angular invoice repository has no refund call/UI flow found. |
| Invoice Return VENTE | PASS functional + architectural | No | A2 VENTE cutover accepted. Purchase invoice return remains on the legacy adapter and is a separate open path. |
| Generic Return | OPEN | Not a global frontend blocker | Must remain distinct from Invoice Return; active UI calls exist, backend writer/cutover is not closed. |
| Immediate transfer A1 | PASS functional + architectural | No | Contract and cutover accepted. Concurrent identical requests were integrity-safe but one received `SQLITE_BUSY`; HTTP replay semantics remain undecided. |
| Tracked transfer | PASS atomicity slice | No | Atomic transaction behavior was accepted; do not merge its contract with immediate transfer. |
| Canonical stock commands + initialize A3/A3.1 | PASS ciblé backend | No | `/api/stock/initialize` is absolute, rejects any existing balance (including zero), supports `Idempotency-Key`, and persists movement/balance atomically. Remaining legacy facade/gateway writers are separate. |
| Money v2 persistence | RATIFIED target; implementation partial | **Yes, Money/financial stability** | Current worktree has versioned scale policy, canonicalizer and exact int64 codec groundwork plus SQLite JDBC codec tests. It is not yet wired through operational pricing entities/JPA/schema/API; legacy columns/data are not migrated. |
| Authenticated browser runtime | OPEN | No for starting integration; yes for runtime sign-off | Not executed in this audit. |

### Remaining Backend Work Map

| Sujet | Statut | Blocking ? | Dépendance frontend |
|---|---|---:|---|
| Money operational SQLite/JPA/API cutover | OPEN / BLOCKING | Yes for exact financial persistence | High for product prices and invoice totals; frontend can progress on non-financial contracts. |
| Generic Return writer cutover | OPEN | No global block | The returns UI calls it; validate its real use case/security/SQLite path before declaring the screen closed. |
| Invoice Return ACHAT | LEGACY / OPEN | No global block | The shared return page may reach this path; keep it explicitly separate from VENTE. |
| Supplier writes and PO submit/approve/cancel | OPEN | No global block | UI actions exist; runtime and durable writer proof remain needed. |
| Agent Daily Session writers | OPEN / not re-audited here | No global block | POS/payment session behavior needs an authenticated role smoke test. |
| Stock product facade / Inventory legacy gateway | OPEN | No global block | Inventory and product-stock screens depend on portions of the bridge; map method-by-method before removal. |
| Immediate transfer concurrent `SQLITE_BUSY` response | OPEN decision | No double-mutation risk demonstrated | Low unless UI retries concurrent submissions; do not silently reinterpret as successful replay. |
| Authenticated browser runtime | OPEN | Runtime release gate | Required for end-to-end UI sign-off, not a substitute for backend SQLite tests. |

## Frontend ↔ Backend Integration Matrix

`Auth` is the Angular route/UI role restriction unless the cell explicitly says backend proof. `DTO` names describe the current frontend contract. The table records implementation, not a claim that the browser workflow was exercised.

| Écran / route | Action | Endpoint / méthode | Request → response DTO | Auth / validation / état UI | Backend | Frontend / écart / priorité |
|---|---|---|---|---|---|---|
| Setup `/setup` | Company, country, VAT, language | `POST /setup/company` | `SetupCompanyRequest → SetupStatusResponse` | Pre-auth setup route; form validation, busy/error state | Active setup endpoint | Country maps to currency and VAT; currency is implicit, not directly selected. Country-to-currency registry mismatch: **P1**. |
| Setup `/setup` | Create store location and finish | `POST /setup/location`, then `POST /setup/quick-finalize` | `SetupLocationRequest`, `SetupLicenseRequest → SetupStatusResponse` | Pre-auth; sequential loading/error states; completion cached locally | Active setup endpoints | Flow uses these endpoints, not the unconsumed setup `business/license/finalize` alternatives. Resume-after-restart/runtime still unverified. |
| Products `/app/products/create` | Create product | `POST /produits` | `ProductCreateRequest → ProductSummary` | ADMIN route; form validation/loading/errors | Migrated Product/Pricing path | Request prices are `number` and required; no exact decimal-string Money transport yet. Money gate: **P1 / blocked by backend**. |
| Products `/app/products/:id/edit` | Update identity/status/prices | `PUT /produits/{id}` | `ProductCreateRequest → ProductSummary` | ADMIN; form states | `UpdateProductUseCase` path accepted | `number` transport plus display fallbacks can blur precision/absence; verify against Money v2 before financial sign-off: **P1**. |
| Product pricing `/app/products/:id/pricing` | Configure purchase/sale prices | `PATCH /produits/{id}/pricing` | `ProductPricingUpdateRequest → ProductSummary` | ADMIN; validation and submit state | Pricing pilot accepted; operational Money JPA still open | Mapper falls back to TND and price formatting has fixed 3-digit templates in places; currency/scale mismatch: **P1**. |
| Product units `/app/products/:id/units` | Configure hierarchy and explicit unit prices | `PUT /produits/{id}/unit-hierarchy` | `UpdateProductUnitHierarchyRequest → ProductUnitHierarchy` | ADMIN; hierarchy form validation | Use case/domain/JPA path accepted | Preserve S17; prices remain TS `number`; no second conversion engine found in this action. Money-dependent fields: **P1 gate**. |
| Product create / initial stock | Initialize opening quantity after product creation | `POST /stock/initialize` | `StockInitializeRequest → StockInitializeResponse` | Product create is ADMIN; explicit partial-failure state with retry/continue choices; retry retains the same key and does not recreate the product | A3.1 contract is absolute, no-existing-balance, idempotent by explicit header | Product and initial stock remain separate transactions; UI now reports partial success and offers controlled recovery. |
| Stock entry `/app/stock/entry` | Initialize stock | `POST /stock/initialize` | `StockInitializeRequest → StockInitializeResponse` | ADMIN route; positive-quantity validation/confirm modal/loading; errors remain visible | A3.1 PASS backend; `Idempotency-Key` header accepted | UI sends the requested absolute quantity; the displayed stock impact remains a preview only. Existing-balance rejection stays authoritative in the backend. |
| Stock entry/exit/transfer/adjust | Persist movement | `/stock/entry`, `/stock/exit`, `/stock/transfer`, `/stock/adjustment` | `StockEntryRequest` / related request → movement result | Entry ADMIN; exit ADMIN/AGENT; confirm and error state | A3 canonical routes accepted; S16/S17 unchanged | Paths and role gates exist. No end-to-end browser runtime in this pass; test conversions only through canonical backend. |
| Locations `/app/stock/organization`, `/locations` | Browse hierarchy / configure locations | role-selected `/admin/stock/locations/*` or `/agent/stock/locations/*`; admin mutations | `CreateLocationCommand`, `LocationUpdateRequest → LocationTreeNode/StockLocationSummary` | ADMIN config; ADMIN/AGENT browse; loading/error states | S16 locked | Endpoint audit reports false missing routes because it does not resolve `locationBase()`; source explicitly switches admin/agent prefixes. Not a confirmed API gap. |
| Procurement `/app/stock/receiving`, `/app/invoices/purchase/create` | Suppliers and PO lifecycle | `/admin/procurement/suppliers`, `/admin/procurement/purchase-orders` | supplier/PO models → supplier/PO responses | ADMIN UI and backend class guards; forms/actions present | Create/receive accepted; supplier and PO transitions remain open architecturally | UI methods cover endpoints; keep transition/runtime proof open rather than treating endpoint coverage as writer migration. |
| Receiving `/app/stock/receiving/:id` | Receive PO line | `POST /admin/procurement/receiving/{orderId}/receive-line` | `ReceiveRequest → ReceiveResponse` | ADMIN; quantity/location validation, busy/error state | Phase 6.1 PASS on real stock/rollback per accepted result | Frontend contract present; authenticated browser path pending. |
| Inventory `/app/stock/inventory` | Create/count/review inventory | `/admin/inventory/sessions*`, `/admin/stock/inventory/adjust` and session routes | inventory session/count models → session responses | ADMIN create/review; ADMIN/AGENT count; loading/error states | Phase 7 accepted; remaining legacy bridge separate | Canonical stock/location contracts must remain untouched. No browser smoke proof yet. |
| Invoice sale `/app/invoices/sale`, `/quick-sale` | Create, edit draft, validate, discount, simple payment | `POST/PUT /factures`, `PATCH /factures/{id}/validation`, `/remise-globale`, `/paiement` | `InvoiceCreateRequest`, `InvoicePaymentRequest → InvoiceDetailResponse` | ADMIN/AGENT route; local draft/cart, submit/loading/error; backend role/ownership checks exist but runtime pending | Create/edit/lines/validate/cancel/payment slices accepted; discount PARTIAL | Lines are composed in the invoice request/update; separate backend line endpoints need not be used. Discount still lacks final real SQLite/auth proof: **P1**. |
| Invoice detail / history | Cancel invoice, inspect payments/returns | `PATCH /factures/{id}/annulation`; detail `GET /factures/{id}` | motif / invoice response | ADMIN/AGENT; confirmation and busy/error state | Cancel slice accepted | Frontend reads payments from invoice detail; separate payment-list endpoint is not called. Runtime ownership check remains part of smoke test. |
| Invoice payment | Batch payment | Backend `POST /factures/{id}/paiements/batch` | `InvoiceBatchPaymentRequest` type exists | No repository method or page call found | Backend slice PASS | No Angular batch-payment action/API binding found: **P1 feature integration gap**. |
| Invoice payment | Refund | Backend `POST /factures/{id}/remboursement` | Backend refund request | No repository method or page action/API call found | Refund PASS; financial only, no stock | Refund cannot currently be initiated from the audited Angular invoice UI: **P1 feature integration gap**. |
| Invoice return `/app/invoices/returns` | Create/cancel partial return | `POST /factures/{id}/retours`; `PATCH /factures/{id}/retours/{returnId}/annulation` | `InvoiceReturnRequest → InvoiceDetailResponse` | ADMIN/AGENT route; location selector, quantity validation, saving/error state | A2 VENTE cutover PASS; ACHAT remains legacy | Public return ID is carried to cancellation; explicitly test VENTE vs ACHAT in authenticated runtime. |
| Immediate transfer `/app/stock/transfers` | Transfer now | `POST /admin/stock/transfers` | immediate transfer request/response | ADMIN route; form/confirm/error state | A1 cutover PASS; concurrent `SQLITE_BUSY` response unresolved | Frontend method exists; characterize retry only if UI/network retry is introduced. |
| Tracked transfer `/app/stock/transfers/list` | Create/submit tracked order | `/admin/transfers*` | `CreateTransferOrderRequest → TransferOrderResponse` | ADMIN; form/state actions | Atomicity accepted, separate model | Frontend service and views present; do not merge it with immediate transfer. |
| POS / sessions `/app/pos-management` | Open/close daily agent session | daily-session endpoints | `AgentDailySession*` models | ADMIN/AGENT routes; session states | Backend writer map remains open | UI/API exists; final invariants and ownership require authenticated browser proof. |

### Audit Tool Caveats

- `npm run endpoint:audit`: **185/245 (76%)**, 212 frontend HTTP calls. This is string/path coverage, not a functional pass rate. It flags dynamic location routes as missing even though `StockQueryService.locationBase()` selects the actual `/admin/...` or `/agent/...` prefix. It also counts unused backend alternatives and endpoints intentionally replaced by embedded invoice create/update payloads.
- The endpoint report does identify actionable absent frontend calls for invoice batch payment and refund. It also reports service revenue, dashboard analytics, setup/license and other optional or not-yet-screened routes; absence is not automatically a product defect unless a visible screen requires them.
- `npm run dto:audit`: 200 Java DTOs, 297 TS interfaces, 112 name matches, 50 perfect, 19 warnings, 43 mismatches, 69% static field coverage. The 301 reported field issues include name-matching false positives, Java-only/TS-only models and unconsumed endpoints; they are not 301 proven runtime bugs. Resolve DTOs per active matrix row, not globally by renaming.
- The UI implements loading/error states and uses shared HTTP/auth/offline interceptors, but this read-only source audit does not prove their behavior against a live authenticated backend.

## Top 10 Functional Gaps

| # | Priorité | Écart démontré | Action de phase |
|---:|---|---|---|
| 1 | **P0 — fixed** | Stock initialize UI previously sent a delta; it now sends the absolute target, rejects zero locally, and retains a stable key for an unchanged retry. | Frontend tests PASS; A3.1 SQLite/JPA regression PASS. Existing-balance rejection remains backend-authoritative. |
| 2 | **P1 — fixed in UI** | Product creation and stock initialization remain separate writes; initialization failure previously navigated as full success. | A visible partial-success state now retains the created product/request and offers retry or explicit continue-without-stock. No atomicity is claimed. |
| 3 | **P1** | Currency catalog mismatch: frontend offers TRY but backend registry/policy does not; country map emits BHD/OMR, but frontend has no definitions and backend does not register them. Unknown display currency falls back to TND. | Choose supported currencies per installation contract; align frontend options and backend registry, never silently relabel unsupported currency as TND. |
| 4 | **P1** | Monetary display bypasses configured currency scale in some UI paths (`1.3-3`, `1.2-2`, `maximumFractionDigits: 3`). | Route all money display through the configured currency formatter; keep quantity/percent formatting separate. |
| 5 | **P1 / BLOCKED** | Money remains represented by TypeScript `number`; current backend price columns are not operationally migrated to exact v2 JPA storage. | Keep Money gate open; define transport representation with backend API work and verify exact SQLite/JPA readback before financial sign-off. |
| 6 | **P1** | Product pricing mapper uses a TND fallback when currency is absent; pricing view model defaults missing prices to zero in some paths. | Preserve absent-vs-zero in the UI model and use configured/snapshotted currency; do not infer zero or currency from a display fallback. |
| 7 | **P1** | Backend batch-payment route and TS request model exist, but no Angular repository call or screen action was found. | Add the user-facing batch workflow only after matching the existing backend request/response and idempotency contract. |
| 8 | **P1** | Backend refund route is accepted and tested, but no Angular refund action/API call was found. | Expose the financial refund flow separately from physical Invoice Return; no stock write from refund. |
| 9 | **P1** | Global discount frontend call exists, but its backend slice remains PARTIAL for real SQLite/auth proof. | Close that backend proof before presenting the UI path as end-to-end verified. |
| 10 | **P1 gate** | Authenticated browser runtime has not been executed for setup, product/pricing, stock, procurement, sales and role/ownership cases. | Run a dedicated smoke campaign after fixing P0 contract mismatches; this is a validation gap, not evidence that every screen is broken. |

Other backend dependencies to keep visible alongside this top ten: Generic Return cutover; Invoice Return ACHAT legacy path; Supplier and remaining PO transition writers; Agent Daily Session writers; remaining stock facade/gateway consumers; A1 concurrent retry response; and the product/stock legacy bridge. These are not reasons to reopen already accepted slices.

## Frontend Phase Status and Next Order

**PHASE STARTED — BACKEND ↔ FRONTEND INTEGRATION.** The initial pass was audit-only; the targeted P0 follow-up below is now implemented. No backend or S16/S17 change was made.

1. Stock Initialize contract alignment and product-create partial-success recovery: **implemented; runtime browser smoke remains pending**.
2. Reconcile the supported currency catalog and prevent TND fallbacks from changing business meaning.
3. Close the exact Money API/JPA/SQLite transport and readback gate; keep financial rounding out of page-local code.
4. Add absent invoice actions (batch payment/refund) only against ratified existing backend contracts.
5. Close global discount SQLite/auth proof and map PO/Supplier/Generic Return/session backend writers as the relevant screens are validated.
6. Run authenticated browser smoke tests with ADMIN and AGENT on the real Electron/Angular app. Electron currently sets `SPRING_PROFILES_ACTIVE=prod,jpa`; the browser runtime itself was not launched in this audit.

Do not modify S16/S17/S18 contracts, add a second location/unit/money engine, or treat the static audit counts as proof of runtime failure.

## P0 Stock Initialize Follow-up — 2026-10-08

- `/app/stock/entry` now sends the absolute requested quantity to `POST /stock/initialize`; `stockDelta` is used only for the preview. Zero and negative initialization quantities are blocked, and the confirmation text describes an absolute initialization.
- An unchanged retry reuses the same `Idempotency-Key`; changing the operation payload creates a new key. A pending request blocks duplicate submission.
- Product creation still precedes stock initialization. If the second operation fails or completes without a result, the page keeps the created product and exact initialization request visible, blocks resubmitting product creation, and offers retry or an explicit continue-without-stock action. Retry reuses the same request/key.
- Frontend verification: `entry.page.spec.ts` and `product-create.page.spec.ts`, **50/50 PASS**; production Angular build PASS. Translation JSON is valid. Targeted `git diff --check` reports three whitespace-only lines in pre-existing edits to `entry.page.spec.ts`; they were left untouched as unrelated.
- Backend regression verification: `StockInitializeSQLiteCharacterizationTest`, **10/10 PASS** under `prod,jpa` against its temporary SQLite database, including V28, active security filters and the real rollback-failure scenario. `smplite.db` was not used or changed.
- Not claimed: authenticated browser runtime, product-plus-stock atomicity, or closure of the Money precision gate. Those remain separate gates.
