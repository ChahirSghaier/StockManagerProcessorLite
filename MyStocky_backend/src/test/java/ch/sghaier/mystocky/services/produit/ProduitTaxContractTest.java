package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.dto.produit.PricingInfoRequest;
import ch.sghaier.mystocky.fiscal.FiscalLocalization;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry;
import ch.sghaier.mystocky.fiscal.LocalizationStatus;
import ch.sghaier.mystocky.fiscal.RoundingPolicy;
import ch.sghaier.mystocky.fiscal.TaxDefinition;
import ch.sghaier.mystocky.fiscal.TaxProfile;
import ch.sghaier.mystocky.fiscal.TaxScope;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProduitTaxContractTest {

    @Mock
    private JpaProductRepository jpaProductRepository;
    @Mock
    private JpaCompanySettingsRepository companySettingsRepository;

    private FiscalLocalizationRegistry fiscalLocalizationRegistry;
    private PricingService pricingService;

    private static final TaxDefinition TVA_19 = new TaxDefinition(
            "TVA_19", "TVA Normale", new BigDecimal("0.190"),
            TaxScope.BOTH, false, true, null, null);
    private static final TaxDefinition TVA_13 = new TaxDefinition(
            "TVA_13", "TVA Réduite", new BigDecimal("0.130"),
            TaxScope.BOTH, false, true, null, null);
    private static final TaxDefinition TVA_7 = new TaxDefinition(
            "TVA_7", "TVA Super-Réduite", new BigDecimal("0.070"),
            TaxScope.BOTH, false, true, null, null);
    private static final TaxDefinition EXO_0 = new TaxDefinition(
            "EXO_0", "Exonéré", BigDecimal.ZERO,
            TaxScope.BOTH, false, true, null, null);

    private static final TaxProfile TN_PROFILE = new TaxProfile(
            "TN-DEFAULT", "TN", LocalDate.of(2020, 1, 1), null,
            "TVA_19", "TVA_19",
            List.of(TVA_19, TVA_13, TVA_7, EXO_0));

    private static final FiscalLocalization TN_LOCALIZATION = new FiscalLocalization(
            "TN", "Tunisie", LocalizationStatus.ENABLED,
            "TND", 3, "DT", RoundingPolicy.DEFAULT_TN,
            List.of(TN_PROFILE));

    @BeforeEach
    void setUp() {
        fiscalLocalizationRegistry = new FiscalLocalizationRegistry();
        pricingService = new PricingService(fiscalLocalizationRegistry, companySettingsRepository);
    }

    @Test
    void createWithTva19ShouldSetTaxCodeAndRate() {
        when(companySettingsRepository.findAll()).thenReturn(List.of(buildCompanySettings("TN")));

        ProductJpa product = new ProductJpa();
        CreateProduitRequest request = buildRequest("TVA_19");

        pricingService.initPricing(product, request);

        assertEquals("TVA_19", product.getTaxCode());
        assertEquals(0, new BigDecimal("0.190").compareTo(product.getTauxTva()));
    }

    @Test
    void createWithTva13ShouldSetTaxCodeAndRate() {
        when(companySettingsRepository.findAll()).thenReturn(List.of(buildCompanySettings("TN")));

        ProductJpa product = new ProductJpa();
        CreateProduitRequest request = buildRequest("TVA_13");

        pricingService.initPricing(product, request);

        assertEquals("TVA_13", product.getTaxCode());
        assertEquals(0, new BigDecimal("0.130").compareTo(product.getTauxTva()));
    }

    @Test
    void createWithExo0ShouldSetTaxCodeAndZeroRate() {
        when(companySettingsRepository.findAll()).thenReturn(List.of(buildCompanySettings("TN")));

        ProductJpa product = new ProductJpa();
        CreateProduitRequest request = buildRequest("EXO_0");

        pricingService.initPricing(product, request);

        assertEquals("EXO_0", product.getTaxCode());
        assertEquals(0, BigDecimal.ZERO.compareTo(product.getTauxTva()));
    }

    @Test
    void createWithUnknownTaxCodeShouldReject() {
        when(companySettingsRepository.findAll()).thenReturn(List.of(buildCompanySettings("TN")));

        ProductJpa product = new ProductJpa();
        CreateProduitRequest request = buildRequest("TVA_99");

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> pricingService.initPricing(product, request));

        assertTrue(ex.getMessage().contains("TVA_99"));
        assertTrue(ex.getMessage().contains("Code fiscal inconnu"));
        assertNull(product.getTaxCode(), "Product must not have taxCode set after failed resolution");
        assertNull(product.getTauxTva(), "Product must not have tauxTva set after failed resolution");
    }

    @Test
    void createWithIncompatibleTaxCodeForJurisdictionShouldReject() {
        when(companySettingsRepository.findAll()).thenReturn(List.of(buildCompanySettings("TN")));

        ProductJpa product = new ProductJpa();
        CreateProduitRequest request = buildRequest("FR_TVA_20");

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> pricingService.initPricing(product, request));

        assertTrue(ex.getMessage().contains("FR_TVA_20"));
        assertTrue(ex.getMessage().contains("Code fiscal inconnu"));
        assertNull(product.getTaxCode());
    }

    @Test
    void createWithNullTaxCodeShouldFallbackToLegacyRate() {
        ProductJpa product = new ProductJpa();
        PricingInfoRequest pricing = PricingInfoRequest.builder()
                .prixAchat(new BigDecimal("10"))
                .prixVente(new BigDecimal("15"))
                .tvaApplicable(true)
                .tauxTva(new BigDecimal("0.19"))
                .devise("TND")
                .build();
        CreateProduitRequest request = CreateProduitRequest.builder()
                .sku("SKU-LEGACY")
                .nom("Legacy Product")
                .categorieId("cat-1")
                .pricingInfo(pricing)
                .taxCode(null)
                .build();

        pricingService.initPricing(product, request);

        assertNull(product.getTaxCode(), "taxCode must remain null when not provided");
        assertEquals(0, new BigDecimal("0.19").compareTo(product.getTauxTva()));
    }

    @Test
    void createWithBlankTaxCodeShouldFallbackToLegacyRate() {
        ProductJpa product = new ProductJpa();
        PricingInfoRequest pricing = PricingInfoRequest.builder()
                .prixAchat(new BigDecimal("10"))
                .prixVente(new BigDecimal("15"))
                .tvaApplicable(false)
                .tauxTva(BigDecimal.ZERO)
                .devise("TND")
                .build();
        CreateProduitRequest request = CreateProduitRequest.builder()
                .sku("SKU-BLANK-TAX")
                .nom("Blank Tax Product")
                .categorieId("cat-1")
                .pricingInfo(pricing)
                .taxCode("  ")
                .build();

        pricingService.initPricing(product, request);

        assertNull(product.getTaxCode(), "Blank taxCode must be treated as null");
        assertEquals(0, BigDecimal.ZERO.compareTo(product.getTauxTva()));
    }

    @Test
    void updatePricingMustNotChangeTaxCode() {
        ProductJpa product = new ProductJpa();
        product.setTaxCode("TVA_19");
        product.setTauxTva(new BigDecimal("0.190"));
        product.setPrixAchat(new BigDecimal("10"));
        product.setPrixVente(new BigDecimal("15"));
        product.setDevise("TND");

        PricingInfoRequest updateRequest = PricingInfoRequest.builder()
                .prixVente(new BigDecimal("20"))
                .build();

        pricingService.updatePricing(product, updateRequest, "user-test");

        assertEquals("TVA_19", product.getTaxCode(), "taxCode must NOT change on pricing update");
        assertEquals(0, new BigDecimal("0.190").compareTo(product.getTauxTva()), "tauxTva must NOT change on pricing update");
        assertEquals(0, new BigDecimal("20").compareTo(product.getPrixVente()), "prixVente should update");
    }

    @Test
    void updatePricingWithDifferentLegacyRateMustNotChangeTaxCode() {
        ProductJpa product = new ProductJpa();
        product.setTaxCode("TVA_13");
        product.setTauxTva(new BigDecimal("0.130"));
        product.setPrixAchat(new BigDecimal("10"));
        product.setPrixVente(new BigDecimal("15"));
        product.setDevise("TND");

        PricingInfoRequest updateRequest = PricingInfoRequest.builder()
                .tauxTva(new BigDecimal("0.19"))
                .prixVente(new BigDecimal("20"))
                .build();

        pricingService.updatePricing(product, updateRequest, "user-test");

        assertEquals("TVA_13", product.getTaxCode(),
                "taxCode must remain TVA_13 even if tauxTva is changed in update");
    }

    private CreateProduitRequest buildRequest(String taxCode) {
        PricingInfoRequest pricing = PricingInfoRequest.builder()
                .prixAchat(new BigDecimal("10"))
                .prixVente(new BigDecimal("15"))
                .tvaApplicable(true)
                .tauxTva(new BigDecimal("0.19"))
                .devise("TND")
                .build();
        return CreateProduitRequest.builder()
                .sku("SKU-TAX-" + taxCode)
                .nom("Product " + taxCode)
                .categorieId("cat-1")
                .pricingInfo(pricing)
                .taxCode(taxCode)
                .build();
    }

    private CompanySettingsJpa buildCompanySettings(String fiscalCountry) {
        CompanySettingsJpa settings = new CompanySettingsJpa();
        settings.setFiscalCountry(fiscalCountry);
        return settings;
    }
}
