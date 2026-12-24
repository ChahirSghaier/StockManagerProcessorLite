package ch.sghaier.mystocky.services.dashboard;

import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceLineJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.dto.dashboard.KpiIndicatifsDTO;
import ch.sghaier.mystocky.dto.reports.ReportPreviewCriteria;
import ch.sghaier.mystocky.dto.reports.ReportPreviewResponse;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.services.ReportPreviewService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.*;

/**
 * R2.2-G: Integration tests for aggregate margin calculations across Dashboard and Reports.
 * Verifies:
 * 1. Partial data indication (e.g. 2 legacy + 3 new invoices -> isPartial = true, coverage count exact).
 * 2. 100% legacy dataset -> grossMarginRate = null (never false 0% or product price estimation).
 * 3. Weighted invoice margin -> totalProfit / totalNetHT * 100 (not simple average of line %).
 * 4. Single source of truth across Invoice, Dashboard, and Reports.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
public class HistoricalProfitAggregatesIntegrationTest {

    @Autowired
    private DashboardKpiService dashboardKpiService;

    @Autowired
    private ReportPreviewService reportPreviewService;

    @Autowired
    private JpaInvoiceRepository jpaInvoiceRepository;

    @Autowired
    private JpaInvoiceLineRepository jpaInvoiceLineRepository;

    @Autowired
    private InvoiceMapper invoiceMapper;

    @BeforeEach
    void setUp() {
        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                "test-admin", null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
        SecurityContextHolder.getContext().setAuthentication(auth);
    }

    @Test
    @Transactional
    @DisplayName("G2/G3: Mixed dataset correctly reports partial margin with exact valuated invoice counts")
    void testMixedDatasetReportsPartialMargin() {
        LocalDateTime now = LocalDateTime.now();

        // 1. Create 2 legacy invoices (coutTotalHT = null)
        InvoiceJpa legacy1 = createInvoice("LEGACY-1", 100.0, 119.0, "PAYEE", now);
        createLine(legacy1, 100.0, null); // null cost

        InvoiceJpa legacy2 = createInvoice("LEGACY-2", 200.0, 238.0, "PAYEE", now);
        createLine(legacy2, 200.0, null); // null cost

        // 2. Create 3 new invoices with historical cost snapshots
        // New 1: netHT=300, cost=200 -> profit=100
        InvoiceJpa new1 = createInvoice("NEW-1", 300.0, 357.0, "PAYEE", now);
        createLine(new1, 300.0, new BigDecimal("200.000"));

        // New 2: netHT=400, cost=300 -> profit=100
        InvoiceJpa new2 = createInvoice("NEW-2", 400.0, 476.0, "PAYEE", now);
        createLine(new2, 400.0, new BigDecimal("300.000"));

        // New 3: netHT=300, cost=100 -> profit=200
        InvoiceJpa new3 = createInvoice("NEW-3", 300.0, 357.0, "PAYEE", now);
        createLine(new3, 300.0, new BigDecimal("100.000"));

        // Convert all to domain models via InvoiceMapper
        List<Facture> factures = List.of(
                mapToFacture(legacy1),
                mapToFacture(legacy2),
                mapToFacture(new1),
                mapToFacture(new2),
                mapToFacture(new3)
        );

        // 3. Test DashboardKpiService.buildKpiIndicatifs
        KpiIndicatifsDTO kpi = dashboardKpiService.buildKpiIndicatifs(
                List.of(), factures, Map.of(), Map.of(), Map.of(), now,
                new OptimizationRuntimeSettings(0.5, 0.3, 0.2, 1.0, 1.0, 1.0, 1.0, 100));

        assertNotNull(kpi);
        // Valuated invoices: 3 out of 5
        assertEquals(3, kpi.getMarginValuatedCount());
        assertEquals(5, kpi.getMarginTotalCount());
        assertEquals(Boolean.TRUE, kpi.getMarginDataPartial(), "Mixed dataset must be marked as partial");

        // Valuated NetHT = 300 + 400 + 300 = 1000. Valuated Cost = 200 + 300 + 100 = 600.
        // Profit = 400. Margin = 400 / 1000 * 100 = 40.00%
        assertNotNull(kpi.getGrossMarginRatePercent());
        assertThat(kpi.getGrossMarginRatePercent()).isEqualTo(40.00);

        // 4. Test ReportPreviewService.buildPreview
        ReportPreviewResponse report = reportPreviewService.buildPreview(
                ReportPreviewCriteria.builder()
                        .salesDateFrom(now.toLocalDate().minusDays(1))
                        .salesDateTo(now.toLocalDate().plusDays(1))
                        .build()
        );

        assertNotNull(report.getSales());
        ReportPreviewResponse.SalesPreview sales = report.getSales();
        assertEquals(Boolean.TRUE, sales.getIsPartialMargin(), "Report must flag partial margin");
        assertEquals(3, sales.getValuatedInvoicesCount());
        assertEquals(5, sales.getTotalPaidInvoicesCount());
        assertThat(sales.getGrossProfit()).isEqualByComparingTo("400.00");
        assertThat(sales.getGrossMarginRate()).isEqualTo(40.0);
    }

    @Test
    @Transactional
    @DisplayName("G2/G3: 100% legacy dataset produces strictly null margin and 0 valuated count (no fake fallback)")
    void testPureLegacyDatasetProducesNullMargin() {
        LocalDateTime now = LocalDateTime.now();

        InvoiceJpa legacy1 = createInvoice("LEG-ONLY-1", 150.0, 178.5, "PAYEE", now);
        createLine(legacy1, 150.0, null);

        InvoiceJpa legacy2 = createInvoice("LEG-ONLY-2", 250.0, 297.5, "PAYEE", now);
        createLine(legacy2, 250.0, null);

        List<Facture> factures = List.of(
                mapToFacture(legacy1),
                mapToFacture(legacy2)
        );

        KpiIndicatifsDTO kpi = dashboardKpiService.buildKpiIndicatifs(
                List.of(), factures, Map.of(), Map.of(), Map.of(), now,
                new OptimizationRuntimeSettings(0.5, 0.3, 0.2, 1.0, 1.0, 1.0, 1.0, 100));

        assertNotNull(kpi);
        assertEquals(0, kpi.getMarginValuatedCount());
        assertEquals(2, kpi.getMarginTotalCount());
        assertNull(kpi.getGrossMarginRatePercent(), "Pure legacy dataset must yield null margin");
        assertEquals(Boolean.FALSE, kpi.getMarginDataPartial());
    }

    @Test
    @DisplayName("G1: Invoice-level margin is weighted from totals, NOT a simple average of line percentages")
    void testInvoiceMarginIsWeightedNotSimpleAverage() {
        // Line 1: netHT = 100, cost = 90 -> profit = 10, margin = 10%
        // Line 2: netHT = 900, cost = 450 -> profit = 450, margin = 50%
        // Simple average of margins = (10 + 50) / 2 = 30%
        // Weighted margin = (10 + 450) / (100 + 900) * 100 = 460 / 1000 * 100 = 46.00%
        InvoiceJpa inv = new InvoiceJpa();
        inv.setId("INV-WEIGHTED-" + UUID.randomUUID());
        inv.setNumeroFacture("FAC-WEIGHTED");
        inv.setType("VENTE");
        inv.setStatut("PAYEE");
        inv.setMontantHt(1000.0);
        inv.setMontantTtc(1190.0);

        InvoiceLineJpa l1 = new InvoiceLineJpa();
        l1.setInvoice(inv);
        l1.setProductId("prod-1");
        l1.setQuantite(1.0);
        l1.setNetHT(new BigDecimal("100.000"));
        l1.setCoutTotalHT(new BigDecimal("90.000"));

        InvoiceLineJpa l2 = new InvoiceLineJpa();
        l2.setInvoice(inv);
        l2.setProductId("prod-2");
        l2.setQuantite(1.0);
        l2.setNetHT(new BigDecimal("900.000"));
        l2.setCoutTotalHT(new BigDecimal("450.000"));

        Facture facture = invoiceMapper.toFacture(inv, List.of(l1, l2), List.of(), List.of());

        assertNotNull(facture.getProfitHT());
        assertThat(facture.getProfitHT()).isEqualByComparingTo("460.000");

        assertNotNull(facture.getMargePct());
        // Must be exactly 46.00%, NOT 30.00% (simple average)
        assertThat(facture.getMargePct()).isEqualTo(46.00);
    }

    private InvoiceJpa createInvoice(String num, double ht, double ttc, String statut, LocalDateTime date) {
        InvoiceJpa jpa = new InvoiceJpa();
        jpa.setId("INV-" + UUID.randomUUID());
        jpa.setNumeroFacture(num);
        jpa.setType("VENTE");
        jpa.setNature("PRODUIT");
        jpa.setStatut(statut);
        jpa.setMontantHt(ht);
        jpa.setMontantTtc(ttc);
        jpa.setDateEmission(date);
        jpa.setDatePaiement(date);
        jpa.setDateCreation(date);
        return jpaInvoiceRepository.save(jpa);
    }

    private InvoiceLineJpa createLine(InvoiceJpa invoice, double netHt, BigDecimal costHt) {
        InvoiceLineJpa line = new InvoiceLineJpa();
        line.setInvoice(invoice);
        line.setProductId("prod-" + UUID.randomUUID());
        line.setNomProduit("Produit Test");
        line.setQuantite(1.0);
        line.setUnite("piece");
        line.setPrixUnitaire(netHt);
        line.setNetHT(BigDecimal.valueOf(netHt).setScale(3));
        line.setTotalTTC(BigDecimal.valueOf(netHt * 1.19).setScale(3));
        line.setCoutUnitaireHT(costHt);
        line.setCoutTotalHT(costHt);
        return jpaInvoiceLineRepository.save(line);
    }

    private Facture mapToFacture(InvoiceJpa jpa) {
        List<InvoiceLineJpa> lines = jpaInvoiceLineRepository.findByInvoice_Id(jpa.getId());
        return invoiceMapper.toFacture(jpa, lines, List.of(), List.of());
    }
}
