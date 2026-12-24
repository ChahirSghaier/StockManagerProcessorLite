package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.DashboardOptimizationSettingsJpa;
import ch.sghaier.mystocky.dto.dashboard.ConstraintDiagnosticDTO;
import ch.sghaier.mystocky.dto.dashboard.DashboardResponse;
import ch.sghaier.mystocky.dto.dashboard.ActivityDTO;
import ch.sghaier.mystocky.dto.dashboard.KpiIndicatifsDTO;
import ch.sghaier.mystocky.dto.dashboard.OptimizationLineDTO;
import ch.sghaier.mystocky.dto.dashboard.ProfitOptimizationDTO;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.services.dashboard.DashboardActivityQueryService;
import ch.sghaier.mystocky.services.dashboard.DashboardKpiService;
import ch.sghaier.mystocky.services.dashboard.DashboardOptimizationService;
import ch.sghaier.mystocky.services.dashboard.DashboardSalesQueryService;
import ch.sghaier.mystocky.services.dashboard.DashboardStockQueryService;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class DashboardServiceTest {

    @Mock
    private DashboardActivityQueryService dashboardActivityQueryService;
    @Mock
    private DashboardSalesQueryService dashboardSalesQueryService;
    @Mock
    private DashboardStockQueryService dashboardStockQueryService;
    @Mock
    private DashboardKpiService dashboardKpiService;
    @Mock
    private DashboardOptimizationService dashboardOptimizationService;
    @Mock
    private DashboardOptimizationSettingsService dashboardOptimizationSettingsService;

    @InjectMocks
    private DashboardService dashboardService;

    @Test
    void getDashboardDataShouldExposeRealKpiAndOptimization() {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime monthStart = now.withDayOfMonth(1).toLocalDate().atStartOfDay();
        LocalDateTime currentDay = now.minusDays(1).isAfter(monthStart) ? now.minusDays(1) : monthStart;

        ProductJpa productA = productJpa(
                "p-a", "Produit A", "A-001",
                new BigDecimal("10"), new BigDecimal("20"), new BigDecimal("120"),
                now.minusDays(10)
        );

        ProductJpa productB = productJpa(
                "p-b", "Produit B", "B-001",
                new BigDecimal("6"), new BigDecimal("11"), new BigDecimal("80"),
                now.minusDays(40)
        );

        Facture salesPaidCurrent = Facture.builder()
                .id("f-vente-1")
                .type(TypeFacture.VENTE)
                .statut(FactureStatus.PAYEE)
                .dateCreation(currentDay)
                .dateEmission(currentDay.toLocalDate())
                .datePaiement(currentDay)
                .montantTTC(new BigDecimal("275.00"))
                .lignes(List.of(
                        line("p-a", "Produit A", 10d, "u", new BigDecimal("20")),
                        line("p-b", "Produit B", 5d, "u", new BigDecimal("15"))
                ))
                .build();

        Facture salesValidatedPrevious = Facture.builder()
                .id("f-vente-2")
                .type(TypeFacture.VENTE)
                .statut(FactureStatus.VALIDEE)
                .dateCreation(currentDay.minusMonths(1))
                .dateEmission(currentDay.minusMonths(1).toLocalDate())
                .montantTTC(new BigDecimal("190.00"))
                .lignes(List.of(
                        line("p-a", "Produit A", 8d, "u", new BigDecimal("19")),
                        line("p-b", "Produit B", 4d, "u", new BigDecimal("14"))
                ))
                .build();

        Facture purchaseValidatedCurrent = Facture.builder()
                .id("f-achat-1")
                .type(TypeFacture.ACHAT)
                .statut(FactureStatus.VALIDEE)
                .dateCreation(currentDay)
                .dateEmission(currentDay.toLocalDate())
                .montantTTC(new BigDecimal("420.00"))
                .lignes(List.of(
                        line("p-a", "Produit A", 40d, "u", new BigDecimal("10"))
                ))
                .build();

        StockBalanceJpa balA = new StockBalanceJpa();
        balA.setProduct(productA);
        balA.setCurrentQuantity(120d);
        StockBalanceJpa balB = new StockBalanceJpa();
        balB.setProduct(productB);
        balB.setCurrentQuantity(80d);

        when(dashboardStockQueryService.loadProductsForDashboard())
                .thenReturn(List.of(productA, productB));
        when(dashboardStockQueryService.loadStockQuantities(anyList()))
                .thenReturn(Map.of("p-a", 120d, "p-b", 80d));
        when(dashboardStockQueryService.isActiveProduct(any()))
                .thenAnswer(invocation -> {
                    ProductJpa p = invocation.getArgument(0);
                    return p != null && !Boolean.FALSE.equals(p.getActif());
                });
        when(dashboardStockQueryService.indexProductsById(anyList()))
                .thenAnswer(invocation -> {
                    List<ProductJpa> products = invocation.getArgument(0);
                    java.util.Map<String, ProductJpa> idx = new java.util.LinkedHashMap<>();
                    for (ProductJpa p : products) {
                        if (p != null && p.getId() != null) idx.put(p.getId(), p);
                    }
                    return idx;
                });
        when(dashboardStockQueryService.calculateTotalStockValue(anyList(), any()))
                .thenReturn(new BigDecimal("3200.00"));
        when(dashboardStockQueryService.resolveSalePrice(any()))
                .thenAnswer(invocation -> {
                    ProductJpa p = invocation.getArgument(0);
                    return p != null && p.getPrixVente() != null ? p.getPrixVente() : BigDecimal.ZERO;
                });
        when(dashboardStockQueryService.resolvePurchasePrice(any()))
                .thenAnswer(invocation -> {
                    ProductJpa p = invocation.getArgument(0);
                    return p != null && p.getPrixAchat() != null ? p.getPrixAchat() : BigDecimal.ZERO;
                });
        when(dashboardStockQueryService.resolveEffectiveUnitCost(any(), any()))
                .thenAnswer(invocation -> {
                    ProductJpa p = invocation.getArgument(0);
                    if (p != null && p.getPrixAchat() != null && p.getPrixAchat().compareTo(BigDecimal.ZERO) > 0)
                        return p.getPrixAchat();
                    BigDecimal fallback = invocation.getArgument(1);
                    return fallback != null ? fallback.multiply(new BigDecimal("0.70")) : BigDecimal.ZERO;
                });
        when(dashboardStockQueryService.resolveUnitMargin(any()))
                .thenAnswer(invocation -> {
                    ProductJpa p = invocation.getArgument(0);
                    BigDecimal sale = p != null && p.getPrixVente() != null ? p.getPrixVente() : BigDecimal.ZERO;
                    BigDecimal cost = p != null && p.getPrixAchat() != null ? p.getPrixAchat() : BigDecimal.ZERO;
                    return sale.subtract(cost).max(BigDecimal.ZERO);
                });

        when(dashboardSalesQueryService.loadFacturesForDashboard())
                .thenReturn(List.of(salesPaidCurrent, salesValidatedPrevious, purchaseValidatedCurrent));
        when(dashboardSalesQueryService.isSalesInvoice(any()))
                .thenAnswer(invocation -> {
                    Facture f = invocation.getArgument(0);
                    return f != null && f.getType() == TypeFacture.VENTE;
                });
        when(dashboardSalesQueryService.isPurchaseInvoiceForStock(any()))
                .thenAnswer(invocation -> {
                    Facture f = invocation.getArgument(0);
                    return f != null && f.getType() == TypeFacture.ACHAT
                            && (f.getStatut() == FactureStatus.VALIDEE || f.getStatut() == FactureStatus.PAYEE);
                });
        when(dashboardSalesQueryService.isSalesInvoiceForDemand(any()))
                .thenAnswer(invocation -> {
                    Facture f = invocation.getArgument(0);
                    return f != null && f.getType() == TypeFacture.VENTE
                            && (f.getStatut() == FactureStatus.VALIDEE || f.getStatut() == FactureStatus.PAYEE);
                });
        when(dashboardSalesQueryService.extractPaidSalesInvoicesForWindow(anyList(), any()))
                .thenAnswer(invocation -> {
                    List<Facture> factures = invocation.getArgument(0);
                    return factures.stream()
                            .filter(f -> f.getType() == TypeFacture.VENTE && f.getStatut() == FactureStatus.PAYEE)
                            .toList();
                });
        when(dashboardSalesQueryService.sumInvoiceAmount(anyList()))
                .thenAnswer(invocation -> {
                    List<Facture> factures = invocation.getArgument(0);
                    return factures.stream()
                            .map(Facture::getMontantTTC)
                            .filter(java.util.Objects::nonNull)
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
                });
        when(dashboardSalesQueryService.resolveInvoiceTimestamp(any()))
                .thenAnswer(invocation -> {
                    Facture f = invocation.getArgument(0);
                    return f.getDateCreation();
                });
        when(dashboardSalesQueryService.resolveRevenueTimestamp(any()))
                .thenAnswer(invocation -> {
                    Facture f = invocation.getArgument(0);
                    return f.getDatePaiement() != null ? f.getDatePaiement() : f.getDateCreation();
                });
        when(dashboardSalesQueryService.resolveInvoiceBusinessDate(any()))
                .thenAnswer(invocation -> {
                    Facture f = invocation.getArgument(0);
                    return f.getDateEmission() != null ? f.getDateEmission() : LocalDate.now();
                });
        when(dashboardSalesQueryService.safeLines(any()))
                .thenAnswer(invocation -> {
                    Facture f = invocation.getArgument(0);
                    return f != null && f.getLignes() != null ? f.getLignes() : List.of();
                });
        when(dashboardSalesQueryService.toQuantity(any()))
                .thenAnswer(invocation -> {
                    LigneFacture line = invocation.getArgument(0);
                    if (line == null || line.getQuantite() == null) return BigDecimal.ZERO;
                    return BigDecimal.valueOf(line.getQuantite());
                });
        when(dashboardSalesQueryService.sumSalesRevenueForWindow(anyList(), any()))
                .thenAnswer(invocation -> {
                    List<Facture> factures = invocation.getArgument(0);
                    return factures.stream()
                            .filter(f -> f.getType() == TypeFacture.VENTE && f.getStatut() == FactureStatus.PAYEE)
                            .map(Facture::getMontantTTC)
                            .filter(java.util.Objects::nonNull)
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
                });

        when(dashboardActivityQueryService.getRecentActivities(anyInt()))
                .thenReturn(List.of(activityDTO()));

        when(dashboardKpiService.estimateDemandNextMonth(anyList(), any(), any()))
                .thenReturn(Map.of("p-a", new BigDecimal("15"), "p-b", new BigDecimal("10")));
        when(dashboardKpiService.estimateSalesCost(anyList(), any(), any()))
                .thenReturn(new BigDecimal("200.00"));
        when(dashboardKpiService.estimateInvoiceCost(any(), any(), any()))
                .thenReturn(new BigDecimal("0.00"));
        when(dashboardKpiService.buildKpiIndicatifs(anyList(), anyList(), any(), any(), any(), any(), any()))
                .thenReturn(KpiIndicatifsDTO.builder()
                        .grossMarginRatePercent(45.50d)
                        .paymentRatePercent(100d)
                        .averageTicketTtc(new BigDecimal("91.67"))
                        .estimatedRevenueNextMonth(new BigDecimal("500.00"))
                        .estimatedProfitNextMonth(new BigDecimal("150.00"))
                        .stockCoverageDays(30d)
                        .demandForecastMapePercent(12.5d)
                        .demandForecastAccuracyPercent(87.5d)
                        .demandForecastSampleSize(2)
                        .build());

        when(dashboardOptimizationService.buildProfitOptimization(anyList(), any(), any(), any()))
                .thenReturn(ProfitOptimizationDTO.builder()
                        .demandEstimationMethod("Test")
                        .optimizationModel("Test")
                        .solverUsed("Test Simplex")
                        .operationalCapacity(new BigDecimal("100"))
                        .capacityUsed(new BigDecimal("80"))
                        .procurementBudget(new BigDecimal("500"))
                        .budgetUsed(new BigDecimal("450"))
                        .maxExpectedProfit(new BigDecimal("150"))
                        .recommendedMix(List.of(
                                OptimizationLineDTO.builder()
                                        .produitId("p-a")
                                        .quantiteOptimale(new BigDecimal("10"))
                                        .expectedProfit(new BigDecimal("50"))
                                        .build()
                        ))
                        .constraintDiagnostics(List.of(
                                ConstraintDiagnosticDTO.builder()
                                        .name("Capacite operationnelle")
                                        .used(new BigDecimal("80"))
                                        .limit(new BigDecimal("100"))
                                        .slack(new BigDecimal("20"))
                                        .saturationPercent(80d)
                                        .active(false)
                                        .build()
                        ))
                        .assumptions(List.of("Test assumption"))
                        .build());

        when(dashboardOptimizationSettingsService.getOrCreateDefault()).thenReturn(defaultSettings());

        DashboardResponse response = dashboardService.getDashboardData();

        assertNotNull(response);
        assertNotNull(response.getStatistics());
        assertEquals(2, response.getStatistics().getTotalProducts());
        assertTrue(response.getStatistics().getMonthlyRevenue().compareTo(BigDecimal.ZERO) > 0);
        assertEquals(response.getStatistics().getMonthlyRevenue(), response.getStatistics().getMonthlySalesRevenue());
        assertTrue(response.getStatistics().getMonthlyPurchases().compareTo(BigDecimal.ZERO) > 0);
        assertTrue(response.getStatistics().getMonthlyGrossProfit().compareTo(BigDecimal.ZERO) > 0);
        assertTrue(response.getStatistics().getSalesInvoicesCount() >= 1);
        assertTrue(response.getStatistics().getPurchaseInvoicesCount() >= 1);

        assertNotNull(response.getMetrics());
        assertNotNull(response.getMetrics().getSalesInvoicesChangePercent());
        assertNotNull(response.getMetrics().getPurchaseInvoicesChangePercent());
        assertNotNull(response.getMetrics().getGrossProfitChangePercent());
        assertNotNull(response.getKpiIndicatifs());
        assertTrue(response.getKpiIndicatifs().getGrossMarginRatePercent() > 0);
        assertTrue(response.getKpiIndicatifs().getEstimatedProfitNextMonth().compareTo(BigDecimal.ZERO) >= 0);
        assertNotNull(response.getKpiIndicatifs().getDemandForecastMapePercent());
        assertNotNull(response.getKpiIndicatifs().getDemandForecastAccuracyPercent());
        assertTrue(response.getKpiIndicatifs().getDemandForecastSampleSize() >= 1);

        assertNotNull(response.getProfitOptimization());
        assertTrue(response.getProfitOptimization().getMaxExpectedProfit().compareTo(BigDecimal.ZERO) > 0);
        assertTrue(response.getProfitOptimization().getRecommendedMix().size() >= 1);
        assertNotNull(response.getProfitOptimization().getSolverUsed());
        assertFalse(response.getProfitOptimization().getSolverUsed().isBlank());
        assertNotNull(response.getProfitOptimization().getConstraintDiagnostics());
        assertTrue(response.getProfitOptimization().getConstraintDiagnostics().size() >= 1);
        assertNotNull(response.getProfitOptimization().getProcurementBudget());
        assertNotNull(response.getProfitOptimization().getBudgetUsed());
        assertTrue(response.getProfitOptimization().getBudgetUsed().compareTo(response.getProfitOptimization().getProcurementBudget()) <= 0);

        assertNotNull(response.getRecentActivities());
        assertEquals(1, response.getRecentActivities().size());
        verify(dashboardOptimizationSettingsService).getOrCreateDefault();
    }

    private ProductJpa productJpa(
            String id, String nom, String sku,
            BigDecimal prixAchat, BigDecimal prixVente, BigDecimal stock,
            LocalDateTime createdAt
    ) {
        ProductJpa p = new ProductJpa();
        p.setId(id);
        p.setNom(nom);
        p.setSku(sku);
        p.setActif(true);
        p.setStatut("EN_STOCK");
        p.setDateCreation(createdAt);
        p.setPrixAchat(prixAchat);
        p.setPrixVente(prixVente);
        p.setDevise("TND");
        return p;
    }

    private LigneFacture line(String productId, String name, double qty, String unit, BigDecimal unitPrice) {
        return LigneFacture.builder()
                .produitId(productId)
                .nomProduit(name)
                .quantite(qty)
                .unite(unit)
                .prixUnitaire(unitPrice)
                .sousTotal(unitPrice.multiply(BigDecimal.valueOf(qty)))
                .build();
    }

    private ActivityDTO activityDTO() {
        return ActivityDTO.builder()
                .id("a-1")
                .type("facture")
                .description("Facture de vente creee")
                .timestamp(LocalDateTime.now().minusHours(2))
                .user("admin")
                .status("CREATE")
                .build();
    }

    private DashboardOptimizationSettingsJpa defaultSettings() {
        DashboardOptimizationSettingsJpa s = new DashboardOptimizationSettingsJpa();
        s.setId(DashboardOptimizationSettingsJpa.DEFAULT_ID);
        s.setDemandWeightM0(0.50);
        s.setDemandWeightM1(0.30);
        s.setDemandWeightM2(0.20);
        s.setDemandSafetyFactor(1.15);
        s.setOperationalCapacityFactor(0.85);
        s.setProcurementBudgetFactor(0.85);
        s.setCategoryCapacityFactor(0.75);
        s.setMaxOptimizationIterations(1200);
        s.setSettlementAmountScoreCap(34d);
        s.setSettlementOverdueScorePerDay(2.4d);
        s.setSettlementOverdueScoreCap(36d);
        s.setSettlementStatusEnAttenteScore(24d);
        s.setSettlementStatusPartiallyPaidScore(18d);
        s.setSettlementStatusValidatedScore(14d);
        s.setSettlementStatusOtherScore(8d);
        s.setSettlementMissingDocumentPenalty(8d);
        s.setSettlementThresholdCritique(75);
        s.setSettlementThresholdHaute(55);
        s.setSettlementThresholdMoyenne(35);
        s.setUpdatedBy("system");
        return s;
    }
}
