# FE-2.4.2 — Invoice financial contract

This document records the invoice invariants implemented and covered by acceptance tests in FE-2.4.2. It does not establish new legal tax rates, settle global-discount policy, or redefine Money v2 product pricing.

## Line pricing and tax source

- `prixTtcSaisi` / `taxIncludedInPrice` controls whether the line calculation extracts tax from a TTC price or adds tax to an HT price. An omitted basis retains the current flow default for legacy callers.
- The product's configured `taxCode` is the fiscal identity for product-backed lines. A missing legacy numeric VAT rate must not override an explicit tax code.
- Tax treatment is kept distinct as `TAXABLE`, `EXEMPT`, `ZERO_RATED`, or `NOT_APPLICABLE`. `EXO_0` identifies an exemption; a configured zero-rate tax remains a separate treatment; an unavailable tax with no explicit exemption is not applicable.
- The active tax profile remains authoritative. This work adds no tax code or statutory rate.

## Totals and rounding

- For manually supplied, no-line invoice totals, values are rounded to three decimals with `HALF_UP` before validation. The accepted invariant is `HT + VAT = TTC`.
- If VAT is omitted but HT and TTC are supplied, VAT is derived as their difference; a TTC below HT is rejected. TTC-only or HT-only input is calculated using the configured invoice applicability/rate. VAT-only input is rejected.
- Line-based totals continue to come from the backend `TaxApplicationService`; invoice tax summaries carry line counts and group by tax code and treatment.
- The current implementation's three-decimal TND calculation policy is not a legal ruling and does not define global-discount allocation. Existing global-discount behavior remains unchanged pending a business decision.

## Exact persistence and history

- New invoice totals and line monetary snapshots are also stored as exact decimal strings in nullable `TEXT` columns. The exact values take precedence on reload; legacy numeric columns remain for compatibility.
- SQLite migration V31 only adds nullable columns. It does not backfill, convert, or rewrite existing invoice values.
- Rows without exact snapshots continue to use the historical numeric values as read. Refreshing such an invoice does not recalculate it or populate exact snapshots. An explicit edit or line mutation opts the invoice into the current calculation path.
- Payment-ledger rows and return amounts remain outside this phase; their exactness and rounding alignment belong to FE-2.4.3.

## Verification

Acceptance coverage includes HT-versus-TTC line pricing, inconsistent manual totals, TND rounding, tax-code precedence without a legacy numeric rate, separate tax treatments, accurate summary line counts, exact SQLite write/reload beyond millime precision available from `Double`, and no backfill/recalculation of legacy values.
