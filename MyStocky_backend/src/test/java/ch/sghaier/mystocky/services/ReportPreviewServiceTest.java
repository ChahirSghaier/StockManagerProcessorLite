package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.AuditLogJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.dto.reports.ReportPreviewCriteria;
import ch.sghaier.mystocky.dto.reports.ReportPreviewResponse;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.export.dto.AuditSearchCriteria;
import ch.sghaier.mystocky.services.dashboard.DashboardKpiService;
import ch.sghaier.mystocky.services.dashboard.DashboardSalesQueryService;
import ch.sghaier.mystocky.services.dashboard.DashboardStockQueryService;
import ch.sghaier.mystocky.services.facture.InvoiceQueryService;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReportPreviewServiceTest {

    @Mock
    private InvoiceQueryService invoiceQueryService;
    @Mock
    private JpaProductRepository jpaProductRepository;
    @Mock
    private JpaStockBalanceRepository stockBalanceRepository;
    @Mock
    private DashboardKpiService dashboardKpiService;
    @Mock
    private AuditQueryService auditQueryService;
    @Mock
    private StockFactQueryService stockFactQueryService;

    private ReportPreviewService service;

    private final LocalDate today = LocalDate.now();
    private final LocalDate monthStart = today.withDayOfMonth(1);
    private final LocalDate lastMonth = monthStart.minusDays(3);

    @BeforeEach
    void setUp() {
        DashboardSalesQueryService salesQueries = new DashboardSalesQueryService(invoiceQueryService);
        DashboardStockQueryService stockQueries = new DashboardStockQueryService(jpaProductRepository, stockBalanceRepository);
        service = new ReportPreviewService(salesQueries, stockQueries, dashboardKpiService, auditQueryService, stockFactQueryService);
    }

    private Facture sale(LocalDate emissionDate, FactureStatus status, String amount) {
        return Facture.builder()
                .type(TypeFacture.VENTE)
                .statut(status)
                .dateEmission(emissionDate)
                .montantTTC(new BigDecimal(amount))
                .montantHT(new BigDecimal(amount))
                .totalCostHT(BigDecimal.ZERO)
                .build();
    }

    private ProductJpa product(String id, boolean actif, String prixAchat, String prixVente) {
        ProductJpa product = new ProductJpa();
        product.setId(id);
        product.setActif(actif);
        product.setPrixAchat(new BigDecimal(prixAchat));
        product.setPrixVente(new BigDecimal(prixVente));
        return product;
    }

    private void stubCatalogue(List<ProductJpa> products, Map<String, Double> quantities) {
        when(jpaProductRepository.findDashboardWindow(any())).thenReturn(new PageImpl<>(products));
        List<StockBalanceJpa> balances = quantities.entrySet().stream().map(entry -> {
            StockBalanceJpa balance = new StockBalanceJpa();
            ProductJpa owner = products.stream()
                    .filter(p -> p.getId().equals(entry.getKey()))
                    .findFirst()
                    .orElseThrow();
            balance.setProduct(owner);
            balance.setCurrentQuantity(entry.getValue());
            return balance;
        }).toList();
        when(stockBalanceRepository.findByProduct_IdIn(anyList())).thenReturn(balances);
        when(stockFactQueryService.estimateStockCoverageDays()).thenReturn(42d);
    }

    private void stubEmptyCatalogue() {
        when(jpaProductRepository.findDashboardWindow(any())).thenReturn(new PageImpl<>(List.of()));
    }

    @Test
    void withoutFilters_previewCountsEverySaleInvoiceOfCurrentMonth() {
        stubEmptyCatalogue();
        when(invoiceQueryService.loadRecentFactures(anyInt())).thenReturn(List.of(
                sale(monthStart.plusDays(1), FactureStatus.PAYEE, "100"),
                sale(monthStart.plusDays(2), FactureStatus.PAYEE, "50"),
                sale(monthStart.plusDays(3), FactureStatus.EN_ATTENTE, "30"),
                sale(lastMonth, FactureStatus.PAYEE, "999"),
                Facture.builder().type(TypeFacture.ACHAT).statut(FactureStatus.PAYEE)
                        .dateEmission(monthStart.plusDays(1)).montantTTC(new BigDecimal("500")).build()
        ));

        ReportPreviewResponse preview = service.buildPreview(null);

        assertThat(preview.getSales().getTotalInvoices()).isEqualTo(3);
        assertThat(preview.getSales().getTotalRevenue()).isEqualByComparingTo("150");
        assertThat(preview.getSales().getPendingInvoices()).isEqualTo(1);
        assertThat(preview.getSales().getGrossProfit()).isEqualByComparingTo("150");
        assertThat(preview.getSales().getAverageTicket()).isEqualByComparingTo("75");
    }

    @Test
    void periodFilter_narrowsTheCountedWindow() {
        stubEmptyCatalogue();
        when(invoiceQueryService.loadRecentFactures(anyInt())).thenReturn(List.of(
                sale(monthStart.plusDays(1), FactureStatus.PAYEE, "100"),
                sale(lastMonth, FactureStatus.PAYEE, "999")
        ));

        ReportPreviewResponse preview = service.buildPreview(ReportPreviewCriteria.builder()
                .salesDateFrom(lastMonth.minusDays(2))
                .salesDateTo(lastMonth.plusDays(1))
                .build());

        assertThat(preview.getSales().getTotalInvoices()).isEqualTo(1);
        assertThat(preview.getSales().getTotalRevenue()).isEqualByComparingTo("999");
    }

    @Test
    void statusFilter_paidOnly_removesPendingFromScopeAndRevenueStaysOnPaid() {
        stubEmptyCatalogue();
        when(invoiceQueryService.loadRecentFactures(anyInt())).thenReturn(List.of(
                sale(monthStart.plusDays(1), FactureStatus.PAYEE, "100"),
                sale(monthStart.plusDays(2), FactureStatus.EN_ATTENTE, "30")
        ));

        ReportPreviewResponse paidPreview = service.buildPreview(ReportPreviewCriteria.builder()
                .salesStatus(FactureStatus.PAYEE)
                .build());
        assertThat(paidPreview.getSales().getTotalInvoices()).isEqualTo(2 - 1);
        assertThat(paidPreview.getSales().getTotalRevenue()).isEqualByComparingTo("100");
        assertThat(paidPreview.getSales().getPendingInvoices()).isZero();

        ReportPreviewResponse unpaidPreview = service.buildPreview(ReportPreviewCriteria.builder()
                .salesStatus(FactureStatus.EN_ATTENTE)
                .build());
        assertThat(unpaidPreview.getSales().getTotalInvoices()).isEqualTo(1);
        assertThat(unpaidPreview.getSales().getTotalRevenue()).isEqualByComparingTo("0");
        assertThat(unpaidPreview.getSales().getPendingInvoices()).isEqualTo(1);
    }

    @Test
    void productFilters_scopeTotalsMarginRateAndKeepCoverageGlobal() {
        ProductJpa active = product("p1", true, "5", "8");
        ProductJpa archived = product("p2", false, "2", "3");
        stubCatalogue(List.of(active, archived), Map.of("p1", 10d, "p2", 4d));

        ReportPreviewResponse defaults = service.buildPreview(ReportPreviewCriteria.builder().build());
        assertThat(defaults.getProducts().getTotalProducts()).isEqualTo(1);
        assertThat(defaults.getProducts().getTotalStockValue()).isEqualByComparingTo("50");
        assertThat(defaults.getProducts().getGrossMarginRate()).isEqualTo(37.5d);
        assertThat(defaults.getProducts().getStockCoverageDays()).isEqualTo(42d);

        ReportPreviewResponse includingInactive = service.buildPreview(ReportPreviewCriteria.builder()
                .productsActiveOnly(false)
                .build());
        assertThat(includingInactive.getProducts().getTotalProducts()).isEqualTo(2);
        assertThat(includingInactive.getProducts().getTotalStockValue()).isEqualByComparingTo("58");

        ReportPreviewResponse stockFloor = service.buildPreview(ReportPreviewCriteria.builder()
                .productsActiveOnly(false)
                .productsStockMin(5)
                .build());
        assertThat(stockFloor.getProducts().getTotalProducts()).isEqualTo(1);
    }

    @Test
    void auditFilters_areForwardedToTheAuditQuery() {
        when(auditQueryService.search(any(AuditSearchCriteria.class))).thenReturn(List.of(new AuditLogJpa(), new AuditLogJpa()));
        stubCatalogue(List.of(product("p1", true, "5", "8")), Map.of("p1", 1d));

        LocalDate from = today.minusDays(9);
        ReportPreviewResponse preview = service.buildPreview(ReportPreviewCriteria.builder()
                .auditDateFrom(from)
                .auditDateTo(today)
                .auditAction("DELETE")
                .build());

        assertThat(preview.getAudit().getTotalEvents()).isEqualTo(2);
        assertThat(preview.getAudit().getPeriodStart()).isEqualTo(from);
        assertThat(preview.getAudit().getPeriodEnd()).isEqualTo(today);

        ArgumentCaptor<AuditSearchCriteria> captor = ArgumentCaptor.forClass(AuditSearchCriteria.class);
        verify(auditQueryService).search(captor.capture());
        assertThat(captor.getValue().getAction()).isEqualTo("DELETE");
        assertThat(captor.getValue().getDateDebut()).isEqualTo(from);
    }
}



