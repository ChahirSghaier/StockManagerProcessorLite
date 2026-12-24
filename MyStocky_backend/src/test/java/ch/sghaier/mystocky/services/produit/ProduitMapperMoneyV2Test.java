package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductImageRepository;
import ch.sghaier.mystocky.dto.produit.PricingInfoResponse;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.MoneyCanonicalizer;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceCodec;
import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceValue;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ProduitMapperMoneyV2Test {
    @Test
    void regularProductReadDoesNotFallbackToHistoricalPricesForManagedMoneyV2() {
        StockThresholdPolicy thresholds = mock(StockThresholdPolicy.class);
        CommercialUnitSemanticsService unitPricing = mock(CommercialUnitSemanticsService.class);
        UnitHierarchyEngine hierarchy = mock(UnitHierarchyEngine.class);
        JpaProductImageRepository images = mock(JpaProductImageRepository.class);
        ProductJsonParser json = mock(ProductJsonParser.class);
        FiscalLocalizationRegistry fiscal = mock(FiscalLocalizationRegistry.class);
        when(images.findByProduct_IdOrderBySortOrderAscIdAsc("money-v2")).thenReturn(List.of());
        when(json.parseStock(org.mockito.ArgumentMatchers.any(ProductJpa.class))).thenReturn(Map.of());
        when(json.parseAttributs(org.mockito.ArgumentMatchers.any(ProductJpa.class))).thenReturn(Map.of());
        when(unitPricing.buildConditioningSummary(org.mockito.ArgumentMatchers.any())).thenReturn(List.of());

        ProductJpa product = new ProductJpa();
        product.setId("money-v2");
        product.setPricingSchemaVersion(2);
        product.setPrixAchat(new BigDecimal("12.345"));
        product.setPrixVente(new BigDecimal("20.000"));
        product.setDevise("TND");
        MoneyPersistenceCodec codec = new MoneyPersistenceCodec(CurrencyScalePolicy.v1());
        MoneyPersistenceValue purchase = codec.encode(new MoneyCanonicalizer(CurrencyScalePolicy.v1())
                .canonicalizeExact(new Money(new BigDecimal("4"), new ch.sghaier.mystocky.pricing.domain.Currency("TND"),
                        PriceBasis.HT)));
        MoneyPersistenceValue sale = codec.encode(new MoneyCanonicalizer(CurrencyScalePolicy.v1())
                .canonicalizeExact(new Money(new BigDecimal("9"), new ch.sghaier.mystocky.pricing.domain.Currency("TND"),
                        PriceBasis.TTC)));
        product.setPrixAchatMinor(purchase.amountMinor());
        product.setPrixAchatCurrency(purchase.currencyCode());
        product.setPrixAchatScale(purchase.currencyScale());
        product.setPrixAchatBasis(purchase.priceBasis());
        product.setPrixAchatScalePolicy(purchase.scalePolicyVersion());
        product.setPrixVenteMinor(sale.amountMinor());
        product.setPrixVenteCurrency(sale.currencyCode());
        product.setPrixVenteScale(sale.currencyScale());
        product.setPrixVenteBasis(sale.priceBasis());
        product.setPrixVenteScalePolicy(sale.scalePolicyVersion());

        ProduitMapper mapper = new ProduitMapper(thresholds, unitPricing, hierarchy, images, json, fiscal);
        var response = mapper.toResponse(product);
        PricingInfoResponse pricing = response.getPricing();
        var listResponse = mapper.toListResponse(product);

        assertEquals("4000", pricing.getPurchaseReferenceHt().amountMinor());
        assertEquals("HT", pricing.getPurchaseReferenceHt().priceBasis());
        assertEquals("9000", pricing.getSaleReferenceTtc().amountMinor());
        assertEquals("TTC", pricing.getSaleReferenceTtc().priceBasis());
        assertEquals("LEGACY_UNKNOWN", pricing.getHistoricalLegacy().purchaseBasis());
        assertNull(pricing.getPrixAchat());
        assertNull(pricing.getPrixAchatHt());
        assertNull(pricing.getPrixVente());
        assertNull(pricing.getPrixVenteTaxe());
        assertNull(response.getValeurStock());
        assertNull(response.getValeurCommerciale());
        assertNull(listResponse.getPrixVente());
        assertEquals("9000", listResponse.getPricing().getSaleReferenceTtc().amountMinor());
        assertNull(listResponse.getValeurStock());
        assertNull(listResponse.getValeurCommerciale());
        verify(unitPricing, never()).buildReferencePrices(org.mockito.ArgumentMatchers.any(),
                org.mockito.ArgumentMatchers.any());
    }

}
