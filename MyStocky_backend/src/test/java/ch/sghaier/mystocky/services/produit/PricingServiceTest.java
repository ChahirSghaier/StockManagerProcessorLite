package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.dto.produit.PricingInfoRequest;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry;
import ch.sghaier.mystocky.services.pricing.PricingDomainService;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;

class PricingServiceTest {

    private final PricingService pricingService = new PricingService(
            mock(FiscalLocalizationRegistry.class),
            mock(JpaCompanySettingsRepository.class)
    );

    @Test
    void initPricingShouldPreserveAbsentZeroAndPositiveSalePrices() {
        ProductJpa absent = new ProductJpa();
        pricingService.initPricing(absent, createRequest(null));
        assertNull(absent.getPrixVente());

        ProductJpa zero = new ProductJpa();
        pricingService.initPricing(zero, createRequest(BigDecimal.ZERO));
        assertEquals(0, BigDecimal.ZERO.compareTo(zero.getPrixVente()));

        ProductJpa positive = new ProductJpa();
        pricingService.initPricing(positive, createRequest(new BigDecimal("10")));
        assertEquals(0, new BigDecimal("10").compareTo(positive.getPrixVente()));
    }

    @Test
    void updatePricingShouldPreserveCurrentAbsentZeroAndPositiveSalePricesWhenOmitted() {
        PricingInfoRequest requestWithoutSalePrice = PricingInfoRequest.builder()
                .devise("TND")
                .build();

        ProductJpa absent = new ProductJpa();
        pricingService.updatePricing(absent, requestWithoutSalePrice, "user-test");
        assertNull(absent.getPrixVente());

        ProductJpa zero = new ProductJpa();
        zero.setPrixVente(BigDecimal.ZERO);
        pricingService.updatePricing(zero, requestWithoutSalePrice, "user-test");
        assertEquals(0, BigDecimal.ZERO.compareTo(zero.getPrixVente()));

        ProductJpa positive = new ProductJpa();
        positive.setPrixVente(new BigDecimal("10"));
        pricingService.updatePricing(positive, requestWithoutSalePrice, "user-test");
        assertEquals(0, new BigDecimal("10").compareTo(positive.getPrixVente()));
    }

    @Test
    void updatePricingShouldAcceptExplicitZeroAndPositiveSalePrices() {
        ProductJpa product = new ProductJpa();
        product.setPrixVente(new BigDecimal("10"));

        pricingService.updatePricing(product, PricingInfoRequest.builder()
                .prixVente(BigDecimal.ZERO)
                .build(), "user-test");
        assertEquals(0, BigDecimal.ZERO.compareTo(product.getPrixVente()));

        product.setPrixVente(null);
        pricingService.updatePricing(product, PricingInfoRequest.builder()
                .prixVente(new BigDecimal("10"))
                .build(), "user-test");
        assertEquals(0, new BigDecimal("10").compareTo(product.getPrixVente()));
    }

    @Test
    void pricingCalculationShouldKeepMissingSalePriceAndDerivedValuesAbsent() {
        PricingDomainService.PriceCalculation calculation = PricingDomainService.compute(
                new BigDecimal("5"), null, "TND", false, true, new BigDecimal("0.19")
        );

        assertNull(calculation.prixVente);
        assertNull(calculation.prixVenteTaxe);
        assertNull(calculation.marge);
        assertNull(calculation.margePercentage);
    }

    @Test
    void updatePricingShouldAllowPartialPayloadAndRecomputeDerivedFields() {
        ProductJpa product = new ProductJpa();
        product.setPrixAchat(new BigDecimal("10"));
        product.setPrixVente(new BigDecimal("15"));

        PricingInfoRequest request = PricingInfoRequest.builder()
                .prixVente(new BigDecimal("18"))
                .build();

        pricingService.updatePricing(product, request, "user-test");

        assertEquals(0, product.getPrixAchat().compareTo(new BigDecimal("10")));
        assertEquals(0, product.getPrixVente().compareTo(new BigDecimal("18")));

        PricingDomainService.PriceCalculation calc = PricingDomainService.compute(
                product.getPrixAchat(), product.getPrixVente(), "TND",
                false, PricingDomainService.isTaxApplicable(product.getTauxTva()), product.getTauxTva()
        );
        assertEquals(0, calc.marge.compareTo(new BigDecimal("8.000")));
    }

    @Test
    void updatePricingShouldRejectEmptyPayload() {
        ProductJpa product = new ProductJpa();
        product.setPrixAchat(new BigDecimal("10"));
        product.setPrixVente(new BigDecimal("15"));

        PricingInfoRequest request = PricingInfoRequest.builder().build();

        assertThrows(IllegalArgumentException.class, () -> pricingService.updatePricing(product, request, "user-test"));
    }

    @Test
    void initPricingShouldRejectNegativePrices() {
        ProductJpa product = new ProductJpa();
        CreateProduitRequest request = CreateProduitRequest.builder()
                .pricingInfo(PricingInfoRequest.builder()
                        .prixAchat(new BigDecimal("-1"))
                        .prixVente(new BigDecimal("5"))
                        .build())
                .build();

        assertThrows(IllegalArgumentException.class, () -> pricingService.initPricing(product, request));
    }

    @Test
    void updatePricingShouldAllowNonTaxableProduct() {
        ProductJpa product = new ProductJpa();
        product.setPrixAchat(new BigDecimal("10"));
        product.setPrixVente(new BigDecimal("15"));

        PricingInfoRequest request = PricingInfoRequest.builder()
                .tvaApplicable(false)
                .prixVente(new BigDecimal("18"))
                .build();

        pricingService.updatePricing(product, request, "user-test");

        assertEquals(0, product.getTauxTva().compareTo(BigDecimal.ZERO));

        PricingDomainService.PriceCalculation calc = PricingDomainService.compute(
                product.getPrixAchat(), product.getPrixVente(), "TND",
                false, false, BigDecimal.ZERO
        );
        assertEquals(0, calc.prixVenteTaxe.compareTo(new BigDecimal("18")));
    }

    private CreateProduitRequest createRequest(BigDecimal salePrice) {
        return CreateProduitRequest.builder()
                .pricingInfo(PricingInfoRequest.builder()
                        .prixAchat(new BigDecimal("5"))
                        .prixVente(salePrice)
                        .tvaApplicable(false)
                        .devise("TND")
                        .build())
                .build();
    }
}
