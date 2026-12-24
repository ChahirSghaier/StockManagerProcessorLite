package ch.sghaier.mystocky.export.analytics;

import ch.sghaier.mystocky.dto.export.AgentReportDTO;
import ch.sghaier.mystocky.dto.export.DailyReportDTO;
import ch.sghaier.mystocky.dto.export.ExecutiveReportDTO;
import ch.sghaier.mystocky.dto.export.ProductReportDTO;
import ch.sghaier.mystocky.domain.entity.AgentDailyFinancialFactJpa;
import ch.sghaier.mystocky.domain.entity.AgentDailySessionJpa;
import ch.sghaier.mystocky.domain.entity.DailyFinancialFactJpa;
import ch.sghaier.mystocky.domain.entity.DailyStockFactJpa;
import ch.sghaier.mystocky.domain.entity.ProductDailySalesFactJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailyFinancialFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailySessionRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaDailyFinancialFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaDailyStockFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductDailySalesFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class ExportQueryService {

    private static final int SCALE = 3;

    private final JpaDailyFinancialFactRepository financialFactRepo;
    private final JpaDailyStockFactRepository stockFactRepo;
    private final JpaProductDailySalesFactRepository productSalesFactRepo;
    private final JpaAgentDailyFinancialFactRepository agentFactRepo;
    private final JpaAgentDailySessionRepository sessionRepo;
    private final JpaProductRepository productRepo;

    public ExportQueryService(
            JpaDailyFinancialFactRepository financialFactRepo,
            JpaDailyStockFactRepository stockFactRepo,
            JpaProductDailySalesFactRepository productSalesFactRepo,
            JpaAgentDailyFinancialFactRepository agentFactRepo,
            JpaAgentDailySessionRepository sessionRepo,
            JpaProductRepository productRepo
    ) {
        this.financialFactRepo = financialFactRepo;
        this.stockFactRepo = stockFactRepo;
        this.productSalesFactRepo = productSalesFactRepo;
        this.agentFactRepo = agentFactRepo;
        this.sessionRepo = sessionRepo;
        this.productRepo = productRepo;
    }

    public DailyReportDTO buildDailyReport(LocalDate date) {
        DailyFinancialFactJpa fin = financialFactRepo.findByFactDate(date).orElse(null);
        DailyStockFactJpa stock = stockFactRepo.findByFactDate(date).orElse(null);

        List<DailyReportDTO.TopProductLine> topProducts = new ArrayList<>();
        List<ProductDailySalesFactJpa> products = productSalesFactRepo.findByFactDate(date);
        products.sort((a, b) -> Double.compare(b.getQtySold(), a.getQtySold()));
        Map<String, String> productNames = productRepo.findAll().stream()
                .filter(p -> p.getId() != null)
                .collect(Collectors.toMap(p -> p.getId(), p -> {
                    try { return p.getNom(); } catch (Exception e) { return p.getId(); }
                }, (a, b) -> a));

        for (int i = 0; i < Math.min(10, products.size()); i++) {
            ProductDailySalesFactJpa p = products.get(i);
            topProducts.add(DailyReportDTO.TopProductLine.builder()
                    .productId(p.getProductId())
                    .productName(productNames.getOrDefault(p.getProductId(), p.getProductId()))
                    .qtySold(p.getQtySold())
                    .revenueTtc(p.getRevenueTtc())
                    .grossProfitHt(p.getGrossProfitHt())
                    .build());
        }

        return DailyReportDTO.builder()
                .date(date.toString())
                .revenueTtc(fin != null ? fin.getRevenueTtc() : 0.0)
                .revenueHt(fin != null ? fin.getRevenueHt() : 0.0)
                .vatAmount(fin != null ? fin.getVatAmount() : 0.0)
                .grossProfitHt(fin != null ? fin.getGrossProfitHt() : 0.0)
                .invoiceCount(fin != null ? fin.getInvoiceCount() : 0)
                .paidInvoiceCount(fin != null ? fin.getPaidInvoiceCount() : 0)
                .paymentRate(fin != null ? fin.getPaymentRate() : 0.0)
                .averageTicketTtc(fin != null ? fin.getAverageTicketTtc() : 0.0)
                .stockValueTtc(stock != null ? stock.getStockValueTtc() : 0.0)
                .activeProductCount(stock != null ? stock.getActiveProductCount() : 0)
                .topProducts(topProducts)
                .build();
    }

    public AgentReportDTO buildAgentReport(String agentId, LocalDate date) {
        Optional<AgentDailyFinancialFactJpa> fact = agentFactRepo.findByFactDateAndAgentId(date, agentId);
        Optional<AgentDailySessionJpa> session = sessionRepo.findByAgentIdAndSessionDate(agentId, date);

        AgentDailyFinancialFactJpa f = fact.orElse(null);
        AgentDailySessionJpa s = session.orElse(null);

        double revenueHt = f != null ? f.getRevenueHt() : 0.0;
        double grossProfit = f != null ? f.getGrossProfitHt() : 0.0;
        double marginRate = revenueHt > 0 ? (grossProfit / revenueHt) * 100.0 : 0.0;

        long durationMinutes = 0;
        boolean autoClosed = false;
        if (s != null && s.getOpenedAt() != null && s.getClosedAt() != null) {
            durationMinutes = java.time.Duration.between(s.getOpenedAt(), s.getClosedAt()).toMinutes();
            autoClosed = Boolean.TRUE.equals(s.getAutoClosed());
        }

        return AgentReportDTO.builder()
                .agentId(agentId)
                .agentName(f != null ? f.getAgentName() : (s != null ? s.getAgentName() : null))
                .date(date.toString())
                .revenueTtc(f != null ? f.getRevenueTtc() : 0.0)
                .revenueHt(revenueHt)
                .vatAmount(f != null ? f.getVatAmount() : 0.0)
                .grossProfitHt(grossProfit)
                .marginRate(marginRate)
                .invoiceCount(f != null ? f.getInvoiceCount() : 0)
                .paidInvoiceCount(f != null ? f.getPaidInvoiceCount() : 0)
                .paymentRate(f != null ? f.getPaymentRate() : 0.0)
                .averageTicketTtc(f != null ? f.getAverageTicketTtc() : 0.0)
                .productSoldQty(f != null ? f.getProductSoldQty() : 0.0)
                .returnCount(f != null ? f.getReturnCount() : 0)
                .expectedCash(f != null ? f.getExpectedCash() : 0.0)
                .declaredCash(f != null ? f.getDeclaredCash() : 0.0)
                .cashDifference(f != null ? f.getCashDifference() : 0.0)
                .cashStatus(f != null ? f.getCashStatus() : "UNVERIFIED")
                .sessionOpenedAt(s != null && s.getOpenedAt() != null ? s.getOpenedAt().toString() : null)
                .sessionClosedAt(s != null && s.getClosedAt() != null ? s.getClosedAt().toString() : null)
                .durationMinutes(durationMinutes)
                .autoClosed(autoClosed)
                .build();
    }

    public ProductReportDTO buildProductReport(int days) {
        LocalDate from = LocalDate.now().minusDays(days);
        String periodLabel = days + " jours";

        List<ProductDailySalesFactJpa> allFacts = productSalesFactRepo.findByFactDateBetween(from, LocalDate.now());

        Map<String, List<ProductDailySalesFactJpa>> byProduct = allFacts.stream()
                .collect(Collectors.groupingBy(ProductDailySalesFactJpa::getProductId));

        Map<String, String> productNames = productRepo.findAll().stream()
                .filter(p -> p.getId() != null)
                .collect(Collectors.toMap(p -> p.getId(), p -> {
                    try { return p.getNom(); } catch (Exception e) { return p.getId(); }
                }, (a, b) -> a));

        List<ProductReportDTO.ProductLine> allLines = new ArrayList<>();
        for (Map.Entry<String, List<ProductDailySalesFactJpa>> entry : byProduct.entrySet()) {
            String pid = entry.getKey();
            List<ProductDailySalesFactJpa> facts = entry.getValue();
            double qty = facts.stream().mapToDouble(ProductDailySalesFactJpa::getQtySold).sum();
            double rev = facts.stream().mapToDouble(ProductDailySalesFactJpa::getRevenueTtc).sum();
            double profit = facts.stream().mapToDouble(ProductDailySalesFactJpa::getGrossProfitHt).sum();
            BigDecimal revBd = BigDecimal.valueOf(rev);
            double margin = revBd.compareTo(BigDecimal.ZERO) > 0
                    ? BigDecimal.valueOf(profit).divide(revBd, SCALE + 2, RoundingMode.HALF_UP).multiply(BigDecimal.valueOf(100)).doubleValue()
                    : 0.0;
            allLines.add(ProductReportDTO.ProductLine.builder()
                    .productId(pid)
                    .productName(productNames.getOrDefault(pid, pid))
                    .qtySold(qty)
                    .revenueTtc(rev)
                    .grossProfitHt(profit)
                    .marginRate(margin)
                    .build());
        }

        allLines.sort((a, b) -> Double.compare(b.getQtySold(), a.getQtySold()));
        List<ProductReportDTO.ProductLine> topSelling = allLines.stream().limit(20).toList();

        List<ProductReportDTO.ProductLine> slowMovers = allLines.stream()
                .filter(l -> l.getQtySold() > 0 && l.getQtySold() < 5)
                .sorted(Comparator.comparingDouble(ProductReportDTO.ProductLine::getQtySold))
                .limit(20).toList();

        List<ProductReportDTO.ProductLine> deadStock = allLines.stream()
                .filter(l -> l.getQtySold() == 0)
                .collect(Collectors.toList());

        List<ProductReportDTO.CategoryLine> categoryBreakdown = new ArrayList<>();
        Map<String, List<ProductDailySalesFactJpa>> byCategory = allFacts.stream()
                .filter(f -> f.getProductCategoryId() != null)
                .collect(Collectors.groupingBy(ProductDailySalesFactJpa::getProductCategoryId));
        for (Map.Entry<String, List<ProductDailySalesFactJpa>> entry : byCategory.entrySet()) {
            double rev = entry.getValue().stream().mapToDouble(ProductDailySalesFactJpa::getRevenueTtc).sum();
            double profit = entry.getValue().stream().mapToDouble(ProductDailySalesFactJpa::getGrossProfitHt).sum();
            double qty = entry.getValue().stream().mapToDouble(ProductDailySalesFactJpa::getQtySold).sum();
            categoryBreakdown.add(ProductReportDTO.CategoryLine.builder()
                    .categoryId(entry.getKey())
                    .revenueTtc(rev)
                    .grossProfitHt(profit)
                    .qtySold(qty)
                    .build());
        }
        categoryBreakdown.sort((a, b) -> Double.compare(b.getRevenueTtc(), a.getRevenueTtc()));

        return ProductReportDTO.builder()
                .periodLabel(periodLabel)
                .days(days)
                .topSelling(topSelling)
                .slowMovers(slowMovers)
                .deadStock(deadStock)
                .categoryBreakdown(categoryBreakdown)
                .build();
    }

    public List<AgentDailyFinancialFactJpa> getAgentFacts(String agentId) {
        return agentFactRepo.findByAgentId(agentId);
    }

    public ExecutiveReportDTO buildExecutiveReport(LocalDate date) {
        DailyFinancialFactJpa fin = financialFactRepo.findByFactDate(date).orElse(null);
        DailyStockFactJpa stock = stockFactRepo.findByFactDate(date).orElse(null);
        List<AgentDailyFinancialFactJpa> agentFacts = agentFactRepo.findByFactDate(date);

        double revHt = fin != null ? fin.getRevenueHt() : 0.0;
        double profit = fin != null ? fin.getGrossProfitHt() : 0.0;
        double globalMargin = revHt > 0 ? (profit / revHt) * 100.0 : 0.0;

        long shortageCount = agentFacts.stream()
                .filter(a -> "SHORTAGE".equals(a.getCashStatus()))
                .count();

        ExecutiveReportDTO.GlobalSummary global = ExecutiveReportDTO.GlobalSummary.builder()
                .revenueTtc(fin != null ? fin.getRevenueTtc() : 0.0)
                .revenueHt(revHt)
                .grossProfitHt(profit)
                .marginRate(globalMargin)
                .invoiceCount(fin != null ? fin.getInvoiceCount() : 0)
                .paidInvoiceCount(fin != null ? fin.getPaidInvoiceCount() : 0)
                .paymentRate(fin != null ? fin.getPaymentRate() : 0.0)
                .activeAgentCount(agentFacts.size())
                .shortageCount((int) shortageCount)
                .build();

        List<ExecutiveReportDTO.AgentSummary> topAgents = agentFacts.stream()
                .sorted((a, b) -> Double.compare(b.getGrossProfitHt(), a.getGrossProfitHt()))
                .limit(10)
                .map(a -> {
                    double m = a.getRevenueHt() > 0 ? (a.getGrossProfitHt() / a.getRevenueHt()) * 100.0 : 0.0;
                    return ExecutiveReportDTO.AgentSummary.builder()
                            .agentId(a.getAgentId())
                            .agentName(a.getAgentName())
                            .revenueTtc(a.getRevenueTtc())
                            .grossProfitHt(a.getGrossProfitHt())
                            .marginRate(m)
                            .cashDifference(a.getCashDifference())
                            .cashStatus(a.getCashStatus())
                            .build();
                })
                .toList();

        List<ProductDailySalesFactJpa> products = productSalesFactRepo.findByFactDate(date);
        products.sort((a, b) -> Double.compare(b.getQtySold(), a.getQtySold()));
        Map<String, String> productNames = productRepo.findAll().stream()
                .filter(p -> p.getId() != null)
                .collect(Collectors.toMap(p -> p.getId(), p -> {
                    try { return p.getNom(); } catch (Exception e) { return p.getId(); }
                }, (a, b) -> a));

        List<ExecutiveReportDTO.ProductSummary> topProducts = products.stream()
                .limit(10)
                .map(p -> ExecutiveReportDTO.ProductSummary.builder()
                        .productId(p.getProductId())
                        .productName(productNames.getOrDefault(p.getProductId(), p.getProductId()))
                        .qtySold(p.getQtySold())
                        .revenueTtc(p.getRevenueTtc())
                        .grossProfitHt(p.getGrossProfitHt())
                        .build())
                .toList();

        List<ExecutiveReportDTO.CashAnomaly> anomalies = agentFacts.stream()
                .filter(a -> "SHORTAGE".equals(a.getCashStatus()) || "SURPLUS".equals(a.getCashStatus()))
                .map(a -> ExecutiveReportDTO.CashAnomaly.builder()
                        .agentId(a.getAgentId())
                        .agentName(a.getAgentName())
                        .expectedCash(a.getExpectedCash())
                        .declaredCash(a.getDeclaredCash())
                        .difference(a.getCashDifference())
                        .cashStatus(a.getCashStatus())
                        .build())
                .toList();

        ExecutiveReportDTO.StockAlertSummary alerts = ExecutiveReportDTO.StockAlertSummary.builder()
                .lowStockCount(stock != null ? stock.getLowStockProductCount() : 0)
                .deadStockCount((int) products.stream().filter(p -> p.getQtySold() == 0).count())
                .stockValueTtc(stock != null ? stock.getStockValueTtc() : 0.0)
                .build();

        return ExecutiveReportDTO.builder()
                .date(date.toString())
                .global(global)
                .topAgents(topAgents)
                .topProducts(topProducts)
                .cashAnomalies(anomalies)
                .stockAlerts(alerts)
                .build();
    }
}
