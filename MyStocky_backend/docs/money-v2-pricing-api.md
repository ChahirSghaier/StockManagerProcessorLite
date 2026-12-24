# Money v2 product pricing API

Money v2 reference prices are accessed separately from the historical product pricing endpoints:

- `GET /api/produits/{productId}/pricing-v2`
- `PUT /api/produits/{productId}/pricing-v2`

The PUT replaces both reference prices. Purchase is required to use basis `HT`; sale is required to use basis `TTC`. The minor-unit amount is a canonical signed int64 decimal **string**, not a JSON number. Currency scale and the supported scale-policy version are mandatory and validated before persistence.
Both price objects are required by PUT; an omitted or null price is not a delete instruction. Clearing a reference requires a separately designed operation.

```json
{
  "purchaseReferenceHt": {
    "amountMinor": "9007199254740993",
    "currencyCode": "TND",
    "currencyScale": 3,
    "priceBasis": "HT",
    "scalePolicyVersion": "money-scale-v1"
  },
  "saleReferenceTtc": {
    "amountMinor": "10000",
    "currencyCode": "TND",
    "currencyScale": 3,
    "priceBasis": "TTC",
    "scalePolicyVersion": "money-scale-v1"
  }
}
```

Example response:

```json
{
  "schemaVersion": 2,
  "purchaseReferenceHt": {
    "amountMinor": "9007199254740993",
    "currencyCode": "TND",
    "currencyScale": 3,
    "priceBasis": "HT",
    "scalePolicyVersion": "money-scale-v1"
  },
  "saleReferenceTtc": {
    "amountMinor": "10000",
    "currencyCode": "TND",
    "currencyScale": 3,
    "priceBasis": "TTC",
    "scalePolicyVersion": "money-scale-v1"
  },
  "historicalLegacy": {
    "purchaseAmount": "12.345",
    "purchaseBasis": "LEGACY_UNKNOWN",
    "saleAmount": "20.000",
    "saleBasis": "HT",
    "currencyCode": "TND"
  },
  "saleHtProjection": {
    "saleHt": {
      "amountMinor": "8403",
      "currencyCode": "TND",
      "currencyScale": 3,
      "priceBasis": "HT",
      "scalePolicyVersion": "money-scale-v1"
    },
    "appliedTaxRate": "0.19",
    "roundingMode": "HALF_UP",
    "recalculatedTtcAmount": "10.000",
    "reproducesReferenceTtc": true
  }
}
```

The response uses the same Money DTOs for the references. Each reference has its own currency; there is no exchange-rate lookup or cross-currency arithmetic. `historicalLegacy` is a separate snapshot of the old raw purchase and sale columns; it is not used as a fallback when the schema version is 2 and a Money v2 reference is absent. The historical purchase amount is marked `LEGACY_UNKNOWN`; historical `prixVente` is recorded as interpreted HT by the legacy contract. `saleHtProjection` is an explicitly rounded projection from the TTC reference; it reports the effective applied tax rate, rounding mode, recalculated TTC, and whether the projection reproduces the reference exactly. It is informational and is never persisted or used to replace the TTC reference.

V1 endpoints remain transitional:

- `PATCH /api/produits/{prod_id}/pricing` interprets `prixVente` as HT and writes the legacy fields.
- `PUT /api/produits/{id}` may include the same legacy pricing request.
- Both legacy mutation paths reject a product once its `pricing_schema_version` is 2. They do not accept the Money v2 request shape.

No fields are removed from the historical DTOs and their existing meanings are unchanged. The V2 endpoints add a distinct request/response contract; the only database additions are the nullable Money v2 columns and schema-version discriminator.
The standard product detail and list reads also expose `pricingSchemaVersion`, `purchaseReferenceHt`, `saleReferenceTtc`, and the separated `historicalLegacy` snapshot under `pricing`. For V2-managed products, their legacy scalar pricing fields, legacy list-price scalar, and legacy price-derived stock metrics are null rather than populated from the old columns; unit-price references sourced from legacy attributes are omitted.

V29 adds the nullable canonical columns without backfill or dual-write. V30 adds SQLite guards requiring all-or-none metadata for each reference, the expected HT/TTC basis, the exact registered scale for `money-scale-v1`, an integer SQLite storage class, and a recognized schema version. It also blocks changes to legacy price columns during or after transition to Money v2. V1 historical rows remain unchanged. Money Precision Gate remains **FAIL / BLOCKING** until the complete production rollout and client integration are separately validated.
