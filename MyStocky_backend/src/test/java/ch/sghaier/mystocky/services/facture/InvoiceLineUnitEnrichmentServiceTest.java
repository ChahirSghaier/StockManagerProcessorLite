package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.pricing.api.ProductUnitPricingPort;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingResult;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingUseCase;
import ch.sghaier.mystocky.pricing.application.ProductUnitPricingUseCase;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.domain.ProductPricing;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.services.CompanyConfigService;
import ch.sghaier.mystocky.services.produit.UnitHierarchyEngine;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InvoiceLineUnitEnrichmentServiceTest {

    private static final ProductId PRODUCT_ID = new ProductId("p-1");
    private static final Currency TND = new Currency("TND");

    @Mock private JpaProductRepository productRepository;
    @Mock private UnitHierarchyEngine unitHierarchyEngine;
    @Mock private MoneyV2ProductPricingUseCase basePricing;
    @Mock private ProductUnitPricingUseCase unitPricing;
    @Mock private CompanyConfigService companyConfigService;
    @InjectMocks private InvoiceLineUnitEnrichmentService service;

    @BeforeEach
    void defaultsToUnqualifiedLegacyPricing() {
        ProductPricing legacy = ProductPricing.legacy("TND", new BigDecimal("999.999"),
                new BigDecimal("1500"), Map.of(), Map.of(), BigDecimal.ZERO, false);
        lenient().when(basePricing.read(PRODUCT_ID))
                .thenReturn(new MoneyV2ProductPricingResult(1, legacy, legacy));
        lenient().when(unitPricing.read(PRODUCT_ID))
                .thenReturn(new ProductUnitPricingPort.Snapshot(1, 1, "piece", TND, Map.of(), Map.of()));
        lenient().when(companyConfigService.getCurrency()).thenReturn("TND");
    }

    @Test
    void convertsPackQuantityAndSnapshotsTheQualifiedMoneyV2BaseCostExactly() {
        ProductJpa product = product();
        when(productRepository.findById("p-1")).thenReturn(Optional.of(product));
        when(unitHierarchyEngine.convertToStockUnit(eq(product), any(), eq("piece")))
                .thenReturn(conversion("piece", "3.000"));
        when(basePricing.read(PRODUCT_ID)).thenReturn(baseSnapshot(new BigDecimal("10.500"), PriceBasis.HT));
        when(unitPricing.read(PRODUCT_ID)).thenReturn(unitSnapshot(1, Map.of()));
        LigneFacture line = line("piece", 3d);

        service.enrichLines(List.of(line), "TND");

        assertEquals(new BigDecimal("10.500"), line.getCoutUnitaireHT());
        assertEquals(new BigDecimal("31.500"), line.getCoutTotalHT());
    }

    @Test
    void preservesAnExplicitZeroTariffAsConfiguredMoney() {
        ProductJpa product = product();
        when(productRepository.findById("p-1")).thenReturn(Optional.of(product));
        when(unitHierarchyEngine.convertToStockUnit(eq(product), any(), eq("piece")))
                .thenReturn(conversion("piece", "3.000"));
        when(basePricing.read(PRODUCT_ID)).thenReturn(baseSnapshot(BigDecimal.ZERO, PriceBasis.HT));
        when(unitPricing.read(PRODUCT_ID)).thenReturn(unitSnapshot(1, Map.of()));
        LigneFacture line = line("piece", 3d);

        service.enrichLines(List.of(line), "TND");

        assertEquals(new BigDecimal("0.000"), line.getCoutUnitaireHT());
        assertEquals(new BigDecimal("0.000"), line.getCoutTotalHT());
    }

    @Test
    void absentV2TariffDoesNotFallBackToLegacyProductColumns() {
        ProductJpa product = product();
        product.setPrixAchat(new BigDecimal("777.777"));
        when(productRepository.findById("p-1")).thenReturn(Optional.of(product));
        when(unitHierarchyEngine.convertToStockUnit(eq(product), any(), eq("piece")))
                .thenReturn(conversion("piece", "3.000"));
        LigneFacture line = line("piece", 3d);

        service.enrichLines(List.of(line), "TND");

        assertNull(line.getCoutUnitaireHT());
        assertNull(line.getCoutTotalHT());
    }

    @Test
    void unitWithoutItsOwnTariffDoesNotFallBackToTheBaseUnitTariff() {
        ProductJpa product = product();
        when(productRepository.findById("p-1")).thenReturn(Optional.of(product));
        when(unitHierarchyEngine.convertToStockUnit(eq(product), any(), eq("carton")))
                .thenReturn(conversion("piece", "24.000"));
        when(basePricing.read(PRODUCT_ID)).thenReturn(baseSnapshot(new BigDecimal("10.000"), PriceBasis.HT));
        when(unitPricing.read(PRODUCT_ID)).thenReturn(unitSnapshot(2, Map.of()));
        LigneFacture line = line("carton", 1d);

        service.enrichLines(List.of(line), "TND");

        assertNull(line.getCoutUnitaireHT());
        assertNull(line.getCoutTotalHT());
    }

    @Test
    void resolvesAdditionalUnitPurchaseTariffAndConvertsItExactlyToBaseUnitCost() {
        ProductJpa product = product();
        when(productRepository.findById("p-1")).thenReturn(Optional.of(product));
        when(unitHierarchyEngine.convertToStockUnit(eq(product), any(), eq("carton")))
                .thenReturn(conversion("piece", "48.000"));
        when(basePricing.read(PRODUCT_ID)).thenReturn(baseSnapshot(new BigDecimal("10.000"), PriceBasis.HT));
        Money cartonHt = new Money(new BigDecimal("24.000"), TND, PriceBasis.HT);
        when(unitPricing.read(PRODUCT_ID)).thenReturn(unitSnapshot(2, Map.of(new Unit("carton"), cartonHt)));
        LigneFacture line = line("carton", 2d);

        service.enrichLines(List.of(line), "TND");

        assertEquals(new BigDecimal("1.000"), line.getCoutUnitaireHT());
        assertEquals(new BigDecimal("48.000"), line.getCoutTotalHT());
    }

    @Test
    void rejectsInvoiceCurrencyMismatchWithoutWritingCost() {
        ProductJpa product = product();
        when(productRepository.findById("p-1")).thenReturn(Optional.of(product));
        when(unitHierarchyEngine.convertToStockUnit(eq(product), any(), eq("piece")))
                .thenReturn(conversion("piece", "3.000"));
        when(basePricing.read(PRODUCT_ID)).thenReturn(baseSnapshot(new BigDecimal("10.000"), PriceBasis.HT));
        when(unitPricing.read(PRODUCT_ID)).thenReturn(unitSnapshot(1, Map.of()));
        LigneFacture line = line("piece", 3d);

        assertThrows(IllegalArgumentException.class, () -> service.enrichLines(List.of(line), "EUR"));
        assertNull(line.getCoutUnitaireHT());
        assertNull(line.getCoutTotalHT());
    }

    @Test
    void rejectsAUnitPurchasePriceWithAnUnqualifiedTaxBasis() {
        ProductJpa product = product();
        when(productRepository.findById("p-1")).thenReturn(Optional.of(product));
        when(unitHierarchyEngine.convertToStockUnit(eq(product), any(), eq("piece")))
                .thenReturn(conversion("piece", "3.000"));
        when(basePricing.read(PRODUCT_ID)).thenReturn(baseSnapshot(new BigDecimal("10.000"), PriceBasis.TTC));
        when(unitPricing.read(PRODUCT_ID)).thenReturn(unitSnapshot(1, Map.of()));
        LigneFacture line = line("piece", 3d);

        assertThrows(IllegalArgumentException.class, () -> service.enrichLines(List.of(line), "TND"));
        assertNull(line.getCoutUnitaireHT());
        assertNull(line.getCoutTotalHT());
    }

    @Test
    void keepsThousandthPrecisionInTheExactMoneyV2Snapshot() {
        ProductJpa product = product();
        when(productRepository.findById("p-1")).thenReturn(Optional.of(product));
        when(unitHierarchyEngine.convertToStockUnit(eq(product), any(), eq("piece")))
                .thenReturn(conversion("piece", "3.000"));
        when(basePricing.read(PRODUCT_ID)).thenReturn(baseSnapshot(new BigDecimal("10.001"), PriceBasis.HT));
        when(unitPricing.read(PRODUCT_ID)).thenReturn(unitSnapshot(1, Map.of()));
        LigneFacture line = line("piece", 3d);

        service.enrichLines(List.of(line), "TND");

        assertEquals(new BigDecimal("10.001"), line.getCoutUnitaireHT());
        assertEquals(new BigDecimal("30.003"), line.getCoutTotalHT());
        assertEquals("money-scale-v1", line.getExactCostSnapshot().scalePolicyVersion());
    }

    @Test
    void keepsAmountsBeyondTheLegacyDecimalColumnRangeWhenInt64CanRepresentThem() {
        ProductJpa product = product();
        when(productRepository.findById("p-1")).thenReturn(Optional.of(product));
        when(unitHierarchyEngine.convertToStockUnit(eq(product), any(), eq("piece")))
                .thenReturn(conversion("piece", "1.000"));
        when(basePricing.read(PRODUCT_ID)).thenReturn(
                baseSnapshot(new BigDecimal("1000000000000000.000"), PriceBasis.HT));
        when(unitPricing.read(PRODUCT_ID)).thenReturn(unitSnapshot(1, Map.of()));
        LigneFacture line = line("piece", 1d);

        service.enrichLines(List.of(line), "TND");

        assertEquals(new BigDecimal("1000000000000000.000"), line.getCoutUnitaireHT());
        assertEquals(new BigDecimal("1000000000000000.000"), line.getCoutTotalHT());
        assertEquals(1_000_000_000_000_000_000L,
                line.getExactCostSnapshot().unitCost().amount().movePointRight(3).longValueExact());
    }

    @Test
    void existingLineNeverReadsCurrentTariffsOrReplacesItsHistoricalSnapshot() {
        ProductJpa product = product();
        when(productRepository.findById("p-1")).thenReturn(Optional.of(product));
        when(unitHierarchyEngine.convertToStockUnit(eq(product), any(), eq("piece")))
                .thenReturn(conversion("piece", "2.000"));
        LigneFacture line = line("piece", 2d);
        line.setId(42L);
        line.setCoutUnitaireHT(new BigDecimal("7.500"));
        line.setCoutTotalHT(new BigDecimal("15.000"));

        service.enrichLines(List.of(line), "TND");

        assertEquals(new BigDecimal("7.500"), line.getCoutUnitaireHT());
        assertEquals(new BigDecimal("15.000"), line.getCoutTotalHT());
        verifyNoInteractions(basePricing, unitPricing);
    }

    @Test
    void missingUnitFailsWithoutAssumingBaseUnitQuantity() {
        ProductJpa product = product();
        when(productRepository.findById("p-1")).thenReturn(Optional.of(product));
        LigneFacture line = line(" ", 3d);

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> service.enrichLines(List.of(line), "TND"));

        assertEquals("Unité de vente obligatoire pour le produit p-1", error.getMessage());
        assertNull(line.getUniteBase());
        assertNull(line.getQuantiteBase());
    }

    @Test
    void conversionExceptionFailsWithoutCopyingEnteredQuantityToBase() {
        ProductJpa product = product();
        when(productRepository.findById("p-1")).thenReturn(Optional.of(product));
        when(unitHierarchyEngine.convertToStockUnit(eq(product), any(), eq("unit-unknown")))
                .thenThrow(new IllegalArgumentException("No conversion factor"));
        LigneFacture line = line("unit-unknown", 3d);

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> service.enrichLines(List.of(line), "TND"));

        assertEquals("Conversion d'unité impossible pour le produit p-1 et l'unité unit-unknown", error.getMessage());
        assertNull(line.getUniteBase());
        assertNull(line.getQuantiteBase());
    }

    @Test
    void nullConversionResultFailsClosed() {
        ProductJpa product = product();
        when(productRepository.findById("p-1")).thenReturn(Optional.of(product));
        when(unitHierarchyEngine.convertToStockUnit(eq(product), any(), eq("carton"))).thenReturn(null);
        LigneFacture line = line("carton", 3d);

        assertThrows(IllegalArgumentException.class, () -> service.enrichLines(List.of(line), "TND"));
        assertNull(line.getUniteBase());
        assertNull(line.getQuantiteBase());
    }

    private ProductJpa product() {
        ProductJpa product = new ProductJpa();
        product.setId("p-1");
        product.setBaseUnit("piece");
        product.setDevise("TND");
        return product;
    }

    private LigneFacture line(String unit, double quantity) {
        return LigneFacture.builder().produitId("p-1").unite(unit).quantite(quantity).build();
    }

    private UnitHierarchyEngine.ConversionResult conversion(String stockUnit, String convertedQuantity) {
        return new UnitHierarchyEngine.ConversionResult("requested", BigDecimal.ONE, stockUnit,
                new BigDecimal(convertedQuantity), "conversion");
    }

    private MoneyV2ProductPricingResult baseSnapshot(BigDecimal amount, PriceBasis basis) {
        Money price = new Money(amount, TND, basis);
        ProductPricing current = new ProductPricing(TND, Optional.of(price), Optional.empty(), Map.of(), Map.of(),
                BigDecimal.ZERO, false);
        ProductPricing legacy = ProductPricing.legacy("TND", null, null, Map.of(), Map.of(), BigDecimal.ZERO, false);
        return new MoneyV2ProductPricingResult(2, current, legacy);
    }

    private ProductUnitPricingPort.Snapshot unitSnapshot(int schemaVersion, Map<Unit, Money> purchasePrices) {
        return new ProductUnitPricingPort.Snapshot(schemaVersion, schemaVersion, "piece", TND,
                Map.of(), purchasePrices);
    }
}
