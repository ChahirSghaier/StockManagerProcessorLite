package ch.sghaier.mystocky.pricing.application;

import ch.sghaier.mystocky.pricing.domain.ProductPricing;
import ch.sghaier.mystocky.pricing.domain.Money;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Objects;

/** Application view keeps canonical v2 prices separate from unqualified legacy history. */
public record MoneyV2ProductPricingResult(
        int pricingSchemaVersion,
        ProductPricing pricing,
        ProductPricing historicalLegacy,
        SaleTaxProjection saleTaxProjection,
        PurchaseTtcProjection purchaseTtcProjection
) {
    public MoneyV2ProductPricingResult {
        if (pricingSchemaVersion != 1 && pricingSchemaVersion != 2) {
            throw new IllegalArgumentException("Unsupported product pricing schema version: " + pricingSchemaVersion);
        }
        Objects.requireNonNull(pricing, "pricing is required");
        Objects.requireNonNull(historicalLegacy, "historicalLegacy is required");
    }

    public MoneyV2ProductPricingResult(int pricingSchemaVersion, ProductPricing pricing,
                                       ProductPricing historicalLegacy) {
        this(pricingSchemaVersion, pricing, historicalLegacy, null, null);
    }

    public MoneyV2ProductPricingResult(int pricingSchemaVersion, ProductPricing pricing,
                                       ProductPricing historicalLegacy, SaleTaxProjection saleTaxProjection) {
        this(pricingSchemaVersion, pricing, historicalLegacy, saleTaxProjection, null);
    }

    public record SaleTaxProjection(
            ch.sghaier.mystocky.pricing.domain.Money saleHt,
            BigDecimal appliedTaxRate,
            String roundingMode,
            BigDecimal recalculatedTtcAmount,
            boolean reproducesReferenceTtc
    ) {
    }

    public record PurchaseTtcProjection(
            Money agentTtc,
            String taxCode,
            BigDecimal appliedTaxRate,
            String fiscalProfileId,
            LocalDate taxEffectiveFrom,
            LocalDate taxEffectiveTo
    ) {
        public PurchaseTtcProjection {
            Objects.requireNonNull(agentTtc, "agentTtc is required");
            Objects.requireNonNull(taxCode, "taxCode is required");
            Objects.requireNonNull(appliedTaxRate, "appliedTaxRate is required");
            Objects.requireNonNull(fiscalProfileId, "fiscalProfileId is required");
        }
    }
}
