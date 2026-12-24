package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.service.ServiceRevenueDTO;
import ch.sghaier.mystocky.dto.service.ServiceRevenueSummaryDTO;
import ch.sghaier.mystocky.dto.service.ServiceRevenueTrendDTO;
import ch.sghaier.mystocky.domain.entity.ServiceDefinitionJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaServiceDefinitionRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaServiceExecutionRepository;
import ch.sghaier.mystocky.utilities.MoneyUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ServiceRevenueService {

    private final JpaInvoiceLineRepository invoiceLineRepository;
    private final JpaServiceDefinitionRepository serviceDefinitionRepository;
    private final JpaServiceExecutionRepository serviceExecutionRepository;

    public ServiceRevenueSummaryDTO getRevenueSummary() {
        List<Object[]> rows = invoiceLineRepository.aggregateServiceRevenue();
        Map<String, ServiceDefinitionJpa> defsByCode = serviceDefinitionRepository.findAll()
                .stream().collect(Collectors.toMap(ServiceDefinitionJpa::getCode, d -> d));

        List<ServiceRevenueDTO> services = new ArrayList<>();
        BigDecimal totalRevenue = BigDecimal.ZERO;
        BigDecimal totalCost = BigDecimal.ZERO;
        long totalExecutions = 0;

        for (Object[] row : rows) {
            String code = (String) row[0];
            double rev = row[1] != null ? ((Number) row[1]).doubleValue() : 0.0;
            double qty = row[2] != null ? ((Number) row[2]).doubleValue() : 0.0;

            ServiceDefinitionJpa def = defsByCode.get(code);
            long completed = serviceExecutionRepository.countByServiceCodeAndStatus(code, "DONE");
            long cancelled = serviceExecutionRepository.countByServiceCodeAndStatus(code, "CANCELLED");

            BigDecimal revenue = BigDecimal.valueOf(rev);
            BigDecimal unitCost = def != null && def.getDefaultCost() != null
                    ? BigDecimal.valueOf(def.getDefaultCost()) : BigDecimal.ZERO;
            BigDecimal estimatedCost = unitCost.multiply(BigDecimal.valueOf(qty));
            BigDecimal profit = revenue.subtract(estimatedCost);
            BigDecimal margin = revenue.compareTo(BigDecimal.ZERO) > 0
                    ? profit.multiply(BigDecimal.valueOf(100)).divide(revenue, 2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO;
            String label = def != null ? def.getLabel() : code;

            totalRevenue = totalRevenue.add(revenue);
            totalCost = totalCost.add(estimatedCost);
            totalExecutions += (long) qty;

            services.add(new ServiceRevenueDTO(
                    code, label, (long) qty,
                    MoneyUtils.money(revenue), MoneyUtils.money(estimatedCost),
                    MoneyUtils.money(profit), margin,
                    qty > 0 ? MoneyUtils.money(revenue.divide(BigDecimal.valueOf(qty), 2, RoundingMode.HALF_UP))
                            : BigDecimal.ZERO,
                    completed, cancelled
            ));
        }

        services.sort(Comparator.comparing(ServiceRevenueDTO::totalRevenue).reversed());

        BigDecimal overallMargin = totalRevenue.compareTo(BigDecimal.ZERO) > 0
                ? totalRevenue.subtract(totalCost).multiply(BigDecimal.valueOf(100))
                        .divide(totalRevenue, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        return new ServiceRevenueSummaryDTO(
                MoneyUtils.money(totalRevenue), MoneyUtils.money(totalCost),
                MoneyUtils.money(totalRevenue.subtract(totalCost)),
                overallMargin, totalExecutions, services
        );
    }

    public List<ServiceRevenueTrendDTO> getRevenueTrend(int months) {
        LocalDate endDate = LocalDate.now();
        LocalDate startDate = endDate.minusMonths(months);
        LocalDateTime start = startDate.atStartOfDay();
        LocalDateTime end = endDate.atTime(LocalTime.MAX);

        List<Object[]> rows = invoiceLineRepository.aggregateServiceRevenueByDate(start, end);
        Map<String, ServiceDefinitionJpa> defsByCode = serviceDefinitionRepository.findAll()
                .stream().collect(Collectors.toMap(ServiceDefinitionJpa::getCode, d -> d));

        Map<YearMonth, TrendAccumulator> trendByMonth = new HashMap<>();

        for (Object[] row : rows) {
            String code = (String) row[0];
            LocalDateTime emission = (LocalDateTime) row[1];
            if (emission == null) continue;
            YearMonth month = YearMonth.from(emission.toLocalDate());
            double rev = row[2] != null ? ((Number) row[2]).doubleValue() : 0.0;
            double qty = row[3] != null ? ((Number) row[3]).doubleValue() : 0.0;

            ServiceDefinitionJpa def = defsByCode.get(code);
            BigDecimal unitCost = def != null && def.getDefaultCost() != null
                    ? BigDecimal.valueOf(def.getDefaultCost()) : BigDecimal.ZERO;

            trendByMonth.computeIfAbsent(month, k -> new TrendAccumulator())
                    .add(BigDecimal.valueOf(rev), unitCost.multiply(BigDecimal.valueOf(qty)), (long) qty);
        }

        List<ServiceRevenueTrendDTO> trend = new ArrayList<>();
        YearMonth current = YearMonth.from(startDate);
        YearMonth endYm = YearMonth.from(endDate);
        while (!current.isAfter(endYm)) {
            TrendAccumulator acc = trendByMonth.get(current);
            trend.add(new ServiceRevenueTrendDTO(
                    current,
                    acc != null ? MoneyUtils.money(acc.revenue) : BigDecimal.ZERO,
                    acc != null ? MoneyUtils.money(acc.cost) : BigDecimal.ZERO,
                    acc != null ? MoneyUtils.money(acc.revenue.subtract(acc.cost)) : BigDecimal.ZERO,
                    acc != null ? acc.count : 0
            ));
            current = current.plusMonths(1);
        }
        return trend;
    }

    public List<ServiceRevenueDTO> getTopServices(int limit) {
        return getRevenueSummary().services().stream().limit(limit).toList();
    }

    private static class TrendAccumulator {
        BigDecimal revenue = BigDecimal.ZERO;
        BigDecimal cost = BigDecimal.ZERO;
        long count = 0;

        void add(BigDecimal rev, BigDecimal cst, long qty) {
            if (rev != null) revenue = revenue.add(rev);
            if (cst != null) cost = cost.add(cst);
            count += qty;
        }
    }
}
