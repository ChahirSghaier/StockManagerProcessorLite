package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.AuditLogJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.dto.reports.ReportPreviewCriteria;
import ch.sghaier.mystocky.dto.reports.ReportPreviewResponse;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.export.dto.AuditSearchCriteria;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.services.dashboard.DashboardKpiService;
import ch.sghaier.mystocky.services.dashboard.DashboardSalesQueryService;
import ch.sghaier.mystocky.services.dashboard.DashboardStockQueryService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * Builds the /api/reports/preview payload from the caller's criteria.
 *
 * Semantics (aligned with the PDF export the preview stands for):
 * - sales: VENTE invoices inside [salesDateFrom, salesDateTo] (defaults: current month),
 *   optionally narrowed to one FactureStatus. totalInvoices counts the scoped set,
 *   revenue/profit/averageTicket are computed over its PAID subset,
 *   pendingInvoices over its unpaid remainder.
 * - products: dashboard catalogue scoped by activeOnly (default true) and stockMin.
 *   totalProducts/totalStockValue/grossMarginRate reflect the scoped set;
 *   stockCoverageDays stays a global indicator (30-day COGS history).
 * - audit: audit events inside the requested window, optionally filtered by action.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ReportPreviewService {

    private final DashboardSalesQueryService dashboardSalesQueryService;
    private final DashboardStockQueryService dashboardStockQueryService;
    private final DashboardKpiService dashboardKpiService;
    private final AuditQueryService auditQueryService;
    private final StockFactQueryService stockFactQueryService;

    public ReportPreviewResponse buildPreview(ReportPreviewCriteria criteria) {
        ReportPreviewCriteria c = criteria != null ? criteria : ReportPreviewCriteria.builder().build();
        LocalDate today = LocalDate.now();

        LocalDate salesFrom = c.getSalesDateFrom() != null ? c.getSalesDateFrom() : today.withDayOfMonth(1);
        LocalDate salesTo = c.getSalesDateTo() != null ? c.getSalesDateTo() : today;
        boolean activeOnly = c.getProductsActiveOnly() == null || c.getProductsActiveOnly();
        int stockMin = c.getProductsStockMin() != null ? Math.max(0, c.getProductsStockMin()) : 0;
        LocalDate auditFrom = c.getAuditDateFrom() != null ? c.getAuditDateFrom() : today.withDayOfMonth(1);
        LocalDate auditTo = c.getAuditDateTo() != null ? c.getAuditDateTo() : today;

        List<ProductJpa> catalogue = dashboardStockQueryService.loadProductsForDashboard();
        Map<String, Double> stockByProductId = dashboardStockQueryService.loadStockQuantities(catalogue);
        Map<String, ProductJpa> productById = dashboardStockQueryService.indexProductsById(catalogue);
        List<Facture> factures = dashboardSalesQueryService.loadFacturesForDashboard();

        return ReportPreviewResponse.builder()
                .sales(buildSales(factures, productById, stockByProductId, salesFrom, salesTo, c.getSalesStatus()))
                .products(buildProducts(catalogue, stockByProductId, activeOnly, stockMin))
                .audit(buildAudit(auditFrom, auditTo, c.getAuditAction()))
                .build();
    }

    private ReportPreviewResponse.SalesPreview buildSales(
            List<Facture> factures,
            Map<String, ProductJpa> productById,
            Map<String, Double> stockByProductId,
            LocalDate from,
            LocalDate to,
            FactureStatus status
    ) {
        List<Facture> inWindow = factures.stream()
                .filter(dashboardSalesQueryService::isSalesInvoice)
                .filter(f -> {
                    LocalDate businessDate = dashboardSalesQueryService.resolveInvoiceBusinessDate(f);
                    return businessDate != null && !businessDate.isBefore(from) && !businessDate.isAfter(to);
                })
                .toList();

        List<Facture> scoped = status != null
                ? inWindow.stream().filter(f -> f.getStatut() == status).toList()
                : inWindow;

        List<Facture> paid = scoped.stream()
                .filter(f -> f.getStatut() == FactureStatus.PAYEE)
                .toList();
        long pending = scoped.stream()
                .filter(f -> f.getStatut() != FactureStatus.PAYEE)
                .count();

        BigDecimal revenueHt = scale(dashboardSalesQueryService.sumInvoiceAmountHt(paid));
        BigDecimal revenueTtc = scale(dashboardSalesQueryService.sumInvoiceAmount(paid));

        // R2.2-G: Calculate gross profit and margin strictly from historical snapshots
        BigDecimal valuatedRevenueHt = BigDecimal.ZERO;
        BigDecimal valuatedCostHt = BigDecimal.ZERO;
        int valuatedCount = 0;
        int totalPaidCount = paid.size();

        for (Facture f : paid) {
            if (f.getTotalCostHT() != null && f.getMontantHT() != null) {
                valuatedRevenueHt = valuatedRevenueHt.add(f.getMontantHT());
                valuatedCostHt = valuatedCostHt.add(f.getTotalCostHT());
                valuatedCount++;
            }
        }

        BigDecimal profit = valuatedCount > 0
                ? scale(valuatedRevenueHt.subtract(valuatedCostHt))
                : null;
        Double marginRate = (profit != null && valuatedRevenueHt.compareTo(BigDecimal.ZERO) > 0)
                ? ch.sghaier.mystocky.services.pricing.PricingDomainService.computeHistoricalMarginPct(profit, valuatedRevenueHt)
                : null;
        boolean isPartial = (totalPaidCount > 0 && valuatedCount > 0 && valuatedCount < totalPaidCount);

        BigDecimal averageTicket = paid.isEmpty()
                ? BigDecimal.ZERO.setScale(2)
                : scale(revenueHt.divide(BigDecimal.valueOf(paid.size()), 2, RoundingMode.HALF_UP));

        return ReportPreviewResponse.SalesPreview.builder()
                .totalInvoices(scoped.size())
                .totalRevenue(revenueHt)
                .grossProfit(profit)
                .grossMarginRate(marginRate)
                .valuatedInvoicesCount(valuatedCount)
                .totalPaidInvoicesCount(totalPaidCount)
                .isPartialMargin(isPartial)
                .revenueHt(revenueHt)
                .revenueTtc(revenueTtc)
                .pendingInvoices((int) pending)
                .averageTicket(averageTicket)
                .build();
    }

    private ReportPreviewResponse.ProductsPreview buildProducts(
            List<ProductJpa> catalogue,
            Map<String, Double> stockByProductId,
            boolean activeOnly,
            int stockMin
    ) {
        List<ProductJpa> scoped = catalogue.stream()
                .filter(p -> !activeOnly || dashboardStockQueryService.isActiveProduct(p))
                .filter(p -> dashboardStockQueryService.sumProductStockQuantity(p, stockByProductId)
                        .compareTo(BigDecimal.valueOf(stockMin)) >= 0)
                .toList();

        BigDecimal stockValue = scale(dashboardStockQueryService.calculateTotalStockValue(scoped, stockByProductId));

        BigDecimal saleValueQty = BigDecimal.ZERO;
        BigDecimal costValueQty = BigDecimal.ZERO;
        for (ProductJpa product : scoped) {
            BigDecimal qty = dashboardStockQueryService.sumProductStockQuantity(product, stockByProductId);
            if (qty.signum() <= 0) {
                continue;
            }
            saleValueQty = saleValueQty.add(dashboardStockQueryService.resolveSalePrice(product).multiply(qty));
            costValueQty = costValueQty.add(dashboardStockQueryService.resolvePurchasePrice(product).multiply(qty));
        }
        double marginRate = saleValueQty.signum() > 0
                ? saleValueQty.subtract(costValueQty)
                        .divide(saleValueQty, 6, RoundingMode.HALF_UP)
                        .multiply(BigDecimal.valueOf(100))
                        .doubleValue()
                : 0.0;

        Double coverageDays = stockFactQueryService.estimateStockCoverageDays();

        return ReportPreviewResponse.ProductsPreview.builder()
                .totalProducts(scoped.size())
                .totalStockValue(stockValue)
                .grossMarginRate(round2(marginRate))
                .stockCoverageDays(round2(coverageDays))
                .build();
    }

    private ReportPreviewResponse.AuditPreview buildAudit(LocalDate from, LocalDate to, String action) {
        AuditSearchCriteria criteria = AuditSearchCriteria.builder()
                .dateDebut(from)
                .dateFin(to)
                .action(hasText(action) ? action.trim() : null)
                .build();
        List<AuditLogJpa> events = auditQueryService.search(criteria);
        return ReportPreviewResponse.AuditPreview.builder()
                .totalEvents(events.size())
                .periodStart(from)
                .periodEnd(to)
                .build();
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private static BigDecimal scale(BigDecimal value) {
        return (value == null ? BigDecimal.ZERO : value).setScale(2, RoundingMode.HALF_UP);
    }

    private static Double round2(Double value) {
        if (value == null) return null;
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }
}
