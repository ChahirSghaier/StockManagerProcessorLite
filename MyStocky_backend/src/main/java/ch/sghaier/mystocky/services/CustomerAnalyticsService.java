package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.crm.CrmDashboardDTO;
import ch.sghaier.mystocky.dto.crm.CrmKpiDTO;
import ch.sghaier.mystocky.dto.crm.CrmRecommendationDTO;
import ch.sghaier.mystocky.dto.crm.CustomerAbcItemDTO;
import ch.sghaier.mystocky.dto.crm.CustomerAbcResponse;
import ch.sghaier.mystocky.dto.crm.RfmScoreDTO;
import ch.sghaier.mystocky.domain.entity.CustomerJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCustomerDailySalesFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaCustomerRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class CustomerAnalyticsService {

    private static final int SCALE = 3;

    private final CustomerDailySalesQueryService customerFactService;
    private final JpaCustomerRepository customerRepo;
    private final JpaCustomerDailySalesFactRepository customerFactRepo;
    private final CustomerRecommendationEngine recommendationEngine;

    public CustomerAnalyticsService(
            CustomerDailySalesQueryService customerFactService,
            JpaCustomerRepository customerRepo,
            JpaCustomerDailySalesFactRepository customerFactRepo,
            CustomerRecommendationEngine recommendationEngine
    ) {
        this.customerFactService = customerFactService;
        this.customerRepo = customerRepo;
        this.customerFactRepo = customerFactRepo;
        this.recommendationEngine = recommendationEngine;
    }

    public CrmDashboardDTO getCrmDashboard() {
        LocalDate now = LocalDate.now();
        LocalDate from30 = now.minusDays(30);
        LocalDate from90 = now.minusDays(90);

        List<CustomerDailySalesQueryService.CustomerSummary> customers30d = customerFactService.getTopCustomers(from30, 500);
        List<CustomerDailySalesQueryService.CustomerSummary> customers90d = customerFactService.getTopCustomers(from90, 500);

        CrmKpiDTO kpis = computeKpis(customers30d, customers90d, now, from30, from90);
        CustomerAbcResponse abc = computeAbcSegmentation(customers90d);
        List<RfmScoreDTO> rfm = computeRfmScores(customers90d, now);
        List<CrmRecommendationDTO> recommendations = computeRecommendations(customers90d, now);

        return CrmDashboardDTO.builder()
                .generatedAt(LocalDateTime.now())
                .kpis(kpis)
                .abcSegmentation(abc)
                .rfmScores(rfm)
                .recommendations(recommendations)
                .build();
    }

    private CrmKpiDTO computeKpis(
            List<CustomerDailySalesQueryService.CustomerSummary> c30d,
            List<CustomerDailySalesQueryService.CustomerSummary> c90d,
            LocalDate now, LocalDate from30, LocalDate from90
    ) {
        long active30 = c30d.size();
        long active90 = c90d.size();

        BigDecimal rev30 = c30d.stream()
                .map(CustomerDailySalesQueryService.CustomerSummary::revenueTtc)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal rev90 = c90d.stream()
                .map(CustomerDailySalesQueryService.CustomerSummary::revenueTtc)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalInvoices90 = BigDecimal.valueOf(c90d.stream()
                .mapToLong(CustomerDailySalesQueryService.CustomerSummary::invoiceCount)
                .sum());
        BigDecimal avgTicket90 = active90 > 0
                ? rev90.divide(totalInvoices90, SCALE, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        double avgFrequency = active90 > 0
                ? (double) c90d.stream().mapToLong(CustomerDailySalesQueryService.CustomerSummary::invoiceCount).sum() / active90
                : 0;

        long totalCustomers = customerRepo.count();

        long newCustomers90 = countNewCustomers(now, from90);
        long inactive90 = countInactive90(from90);

        double retentionRate = totalCustomers > 0
                ? (double) active90 / totalCustomers * 100
                : 0;

        return CrmKpiDTO.builder()
                .activeCustomers30d(active30)
                .activeCustomers90d(active90)
                .totalCustomers(totalCustomers)
                .revenue30d(rev30.setScale(2, RoundingMode.HALF_UP))
                .revenue90d(rev90.setScale(2, RoundingMode.HALF_UP))
                .averageTicket90d(avgTicket90.setScale(2, RoundingMode.HALF_UP))
                .purchaseFrequency90d(BigDecimal.valueOf(Math.round(avgFrequency * 100.0) / 100.0))
                .retentionRate90d(BigDecimal.valueOf(Math.round(retentionRate * 100.0) / 100.0))
                .newCustomers90d(newCustomers90)
                .inactiveCustomers90d(inactive90)
                .build();
    }

    private long countNewCustomers(LocalDate now, LocalDate since) {
        return customerRepo.countNewCustomers(since.atStartOfDay(), now.atTime(23, 59, 59));
    }

    private long countInactive90(LocalDate from90) {
        LocalDate inactiveBefore = LocalDate.now().minusDays(60);
        List<Object[]> inactiveRows = customerFactRepo.findInactiveCustomers(from90, inactiveBefore);
        return inactiveRows.size();
    }

    private CustomerAbcResponse computeAbcSegmentation(List<CustomerDailySalesQueryService.CustomerSummary> customers) {
        List<Long> ids = customers.stream().map(CustomerDailySalesQueryService.CustomerSummary::customerId).toList();
        Map<Long, String> names = getCustomerNames(ids);

        List<CustomerAbcItemDTO> items = new ArrayList<>();
        double totalRevenue = 0;

        for (CustomerDailySalesQueryService.CustomerSummary cs : customers) {
            double rev = cs.revenueTtc().doubleValue();
            if (rev <= 0) continue;
            totalRevenue += rev;
            items.add(CustomerAbcItemDTO.builder()
                    .customerId(cs.customerId())
                    .customerName(names.getOrDefault(cs.customerId(), "Client #" + cs.customerId()))
                    .revenueTtc(cs.revenueTtc())
                    .revenuePercent(0)
                    .cumulativePercent(0)
                    .abcClass("")
                    .invoiceCount(cs.invoiceCount())
                    .averageTicket(cs.averageTicket())
                    .build());
        }

        items.sort((a, b) -> b.getRevenueTtc().compareTo(a.getRevenueTtc()));

        double cumul = 0;
        long classA = 0, classB = 0, classC = 0;

        for (CustomerAbcItemDTO item : items) {
            double pct = totalRevenue > 0 ? item.getRevenueTtc().doubleValue() / totalRevenue * 100 : 0;
            item.setRevenuePercent(pct);
            cumul += pct;
            item.setCumulativePercent(Math.min(cumul, 100.0));

            if (cumul <= 80.0) {
                item.setAbcClass("A");
                classA++;
            } else if (cumul <= 95.0) {
                item.setAbcClass("B");
                classB++;
            } else {
                item.setAbcClass("C");
                classC++;
            }
        }

        long total = classA + classB + classC;

        CustomerAbcResponse.AbcSummary summary = CustomerAbcResponse.AbcSummary.builder()
                .classACount(classA)
                .classBCount(classB)
                .classCCount(classC)
                .classAPercentOfTotal(total > 0 ? (double) classA / total * 100 : 0)
                .classBPercentOfTotal(total > 0 ? (double) classB / total * 100 : 0)
                .classCPercentOfTotal(total > 0 ? (double) classC / total * 100 : 0)
                .build();

        return CustomerAbcResponse.builder().items(items).summary(summary).build();
    }

    private List<RfmScoreDTO> computeRfmScores(
            List<CustomerDailySalesQueryService.CustomerSummary> customers90d, LocalDate now
    ) {
        if (customers90d.isEmpty()) return List.of();

        List<Long> ids = customers90d.stream().map(CustomerDailySalesQueryService.CustomerSummary::customerId).toList();
        Map<Long, String> names = getCustomerNames(ids);

        List<Object[]> lastPurchaseRows = customerFactRepo.findLastPurchaseByCustomer(now.minusDays(365));
        Map<Long, LocalDate> lastPurchaseByCustomer = new HashMap<>();
        for (Object[] row : lastPurchaseRows) {
            Long cid = toLong(row[0]);
            if (row[1] instanceof LocalDate ld) {
                lastPurchaseByCustomer.put(cid, ld);
            }
        }

        List<Double> revenues = customers90d.stream()
                .map(c -> c.revenueTtc().doubleValue())
                .sorted()
                .toList();

        double q1 = percentile(revenues, 0.25);
        double median = percentile(revenues, 0.50);
        double q3 = percentile(revenues, 0.75);

        List<RfmScoreDTO> results = new ArrayList<>();

        for (CustomerDailySalesQueryService.CustomerSummary cs : customers90d) {
            Long cid = cs.customerId();

            LocalDate lastPurchase = lastPurchaseByCustomer.get(cid);
            long daysSinceLast = lastPurchase != null
                    ? ChronoUnit.DAYS.between(lastPurchase, now)
                    : 365;

            int recencyScore;
            if (daysSinceLast <= 7) recencyScore = 4;
            else if (daysSinceLast <= 30) recencyScore = 3;
            else if (daysSinceLast <= 60) recencyScore = 2;
            else recencyScore = 1;

            int frequencyScore;
            long invoiceCount = cs.invoiceCount();
            if (invoiceCount >= 10) frequencyScore = 4;
            else if (invoiceCount >= 5) frequencyScore = 3;
            else if (invoiceCount >= 2) frequencyScore = 2;
            else frequencyScore = 1;

            double rev = cs.revenueTtc().doubleValue();
            int monetaryScore;
            if (rev >= q3) monetaryScore = 4;
            else if (rev >= median) monetaryScore = 3;
            else if (rev >= q1) monetaryScore = 2;
            else monetaryScore = 1;

            int rfmTotal = recencyScore + frequencyScore + monetaryScore;

            String rfmSegment;
            if (rfmTotal >= 10) rfmSegment = "VIP";
            else if (rfmTotal >= 7) rfmSegment = "LOYAL";
            else if (rfmTotal >= 5) rfmSegment = "REGULAR";
            else rfmSegment = "AT_RISK";

            results.add(RfmScoreDTO.builder()
                    .customerId(cid)
                    .customerName(names.getOrDefault(cid, "Client #" + cid))
                    .recencyScore(recencyScore)
                    .frequencyScore(frequencyScore)
                    .monetaryScore(monetaryScore)
                    .rfmTotal(rfmTotal)
                    .rfmSegment(rfmSegment)
                    .daysSinceLastPurchase(daysSinceLast)
                    .invoiceCount(invoiceCount)
                    .revenueTtc(cs.revenueTtc())
                    .build());
        }

        results.sort((a, b) -> Integer.compare(b.getRfmTotal(), a.getRfmTotal()));
        return results;
    }

    private List<CrmRecommendationDTO> computeRecommendations(
            List<CustomerDailySalesQueryService.CustomerSummary> customers90d, LocalDate now
    ) {
        if (customers90d.isEmpty()) return List.of();

        List<Long> ids = customers90d.stream().map(CustomerDailySalesQueryService.CustomerSummary::customerId).toList();
        Map<Long, String> names = getCustomerNames(ids);
        CustomerAbcResponse abc = computeAbcSegmentation(customers90d);
        Map<Long, String> abcByCustomer = abc.getItems().stream()
                .collect(Collectors.toMap(CustomerAbcItemDTO::getCustomerId, CustomerAbcItemDTO::getAbcClass, (a, b) -> a));

        List<Object[]> lastPurchaseRows = customerFactRepo.findLastPurchaseByCustomer(now.minusDays(365));
        Map<Long, LocalDate> lastPurchaseByCustomer = new HashMap<>();
        for (Object[] row : lastPurchaseRows) {
            Long cid = toLong(row[0]);
            if (row[1] instanceof LocalDate ld) {
                lastPurchaseByCustomer.put(cid, ld);
            }
        }

        List<CrmRecommendationDTO> items = new ArrayList<>();

        for (CustomerDailySalesQueryService.CustomerSummary cs : customers90d) {
            Long cid = cs.customerId();
            LocalDate lastPurchase = lastPurchaseByCustomer.get(cid);
            long daysSinceLast = lastPurchase != null
                    ? ChronoUnit.DAYS.between(lastPurchase, now)
                    : 365;

            String abcClass = abcByCustomer.getOrDefault(cid, "C");
            double paymentRate = cs.paymentRate().doubleValue();
            double avgTicket = cs.averageTicket().doubleValue();

            CustomerRecommendationEngine.CustomerKpiData kpiData = new CustomerRecommendationEngine.CustomerKpiData(
                    cid,
                    names.getOrDefault(cid, "Client #" + cid),
                    cs.revenueTtc().doubleValue(),
                    cs.invoiceCount(),
                    avgTicket,
                    daysSinceLast,
                    abcClass,
                    paymentRate
            );

            Optional<CrmRecommendationDTO> recOpt = recommendationEngine.evaluate(kpiData);
            recOpt.ifPresent(items::add);
        }

        items.sort((a, b) -> Integer.compare(b.getUrgencyScore(), a.getUrgencyScore()));
        return items;
    }

    private Map<Long, String> getCustomerNames() {
        return customerRepo.findAll().stream()
                .filter(c -> c.getId() != null)
                .collect(Collectors.toMap(CustomerJpa::getId, CustomerJpa::getFullName, (a, b) -> a));
    }

    private Map<Long, String> getCustomerNames(List<Long> ids) {
        if (ids == null || ids.isEmpty()) return Map.of();
        return customerRepo.findNamesByIds(ids).stream()
                .filter(row -> row[0] != null && row[1] != null)
                .collect(Collectors.toMap(
                        row -> ((Number) row[0]).longValue(),
                        row -> (String) row[1],
                        (a, b) -> a));
    }

    private static double percentile(List<Double> sorted, double p) {
        if (sorted.isEmpty()) return 0;
        int idx = (int) Math.ceil(p * sorted.size()) - 1;
        idx = Math.max(0, Math.min(idx, sorted.size() - 1));
        return sorted.get(idx);
    }

    private static Long toLong(Object val) {
        if (val == null) return 0L;
        if (val instanceof Number n) return n.longValue();
        return 0L;
    }
}
