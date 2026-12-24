package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.LocalDate;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record MoneyV2PricingResponse(
        int schemaVersion,
        MoneyV2PriceDto purchaseReferenceHt,
        MoneyV2PriceDto purchaseAgentTtc,
        PurchaseTaxProjection purchaseTaxProjection,
        MoneyV2PriceDto saleReferenceTtc,
        HistoricalPricingSnapshot historicalLegacy,
        SaleTaxProjection saleHtProjection
) {
    public record HistoricalPricingSnapshot(
            String purchaseAmount,
            String purchaseBasis,
            String saleAmount,
            String saleBasis,
            String currencyCode
    ) {
    }

    public record SaleTaxProjection(
            MoneyV2PriceDto saleHt,
            String appliedTaxRate,
            String roundingMode,
            String recalculatedTtcAmount,
            boolean reproducesReferenceTtc
    ) {
    }

    public record PurchaseTaxProjection(
            String taxCode,
            String appliedTaxRate,
            String fiscalProfileId,
            LocalDate effectiveFrom,
            LocalDate effectiveTo,
            String roundingMode
    ) {
    }
}
