package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.CustomerDailySalesFactJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCustomerDailySalesFactRepository;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class CustomerDailySalesQueryService {

    private static final int SCALE = 3;

    private final JpaCustomerDailySalesFactRepository repo;

    public CustomerDailySalesQueryService(JpaCustomerDailySalesFactRepository repo) {
        this.repo = repo;
    }

    public boolean hasCustomerFacts() {
        return repo.count() > 0;
    }

    @Cacheable("customerSalesFacts")
    public List<CustomerDailySalesFactJpa> getFactsBetween(LocalDate from, LocalDate to) {
        return repo.findByFactDateBetween(from, to);
    }

    public List<CustomerSummary> getTopCustomers(LocalDate from, int limit) {
        List<Object[]> rows = repo.aggregateCustomerRevenue(from);
        return rows.stream()
                .limit(limit)
                .map(this::toSummary)
                .toList();
    }

    public List<CustomerSummary> getInactiveCustomers(LocalDate from, LocalDate inactiveBefore, int limit) {
        List<Object[]> rows = repo.findInactiveCustomers(from, inactiveBefore);
        return rows.stream()
                .limit(limit)
                .map(r -> new CustomerSummary(
                        toLong(r[0]), 0L, BigDecimal.ZERO, BigDecimal.ZERO,
                        BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO))
                .toList();
    }

    public long countActiveCustomers(LocalDate since) {
        List<Object[]> rows = repo.aggregateCustomerRevenue(since);
        return rows.size();
    }

    private CustomerSummary toSummary(Object[] row) {
        Long customerId = toLong(row[0]);
        BigDecimal revenueTtc = toBigDecimal(row[1]);
        BigDecimal revenueHt = toBigDecimal(row[2]);
        BigDecimal grossProfitHt = toBigDecimal(row[3]);
        long invoiceCount = toLong(row[4]);
        long paidCount = toLong(row[5]);
        double qtySold = toDouble(row[6]);
        BigDecimal avgTicket = toBigDecimal(row[7]);
        BigDecimal paymentRate = invoiceCount > 0
                ? BigDecimal.valueOf(paidCount).multiply(BigDecimal.valueOf(100))
                        .divide(BigDecimal.valueOf(invoiceCount), SCALE, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        return new CustomerSummary(customerId, invoiceCount, revenueTtc, revenueHt,
                grossProfitHt, avgTicket, paymentRate, BigDecimal.valueOf(qtySold));
    }

    private static Long toLong(Object val) {
        if (val == null) return 0L;
        if (val instanceof Number n) return n.longValue();
        return 0L;
    }

    private static BigDecimal toBigDecimal(Object val) {
        if (val == null) return BigDecimal.ZERO;
        if (val instanceof Number n) return BigDecimal.valueOf(n.doubleValue()).setScale(SCALE, RoundingMode.HALF_UP);
        return BigDecimal.ZERO;
    }

    private static double toDouble(Object val) {
        if (val == null) return 0.0;
        if (val instanceof Number n) return n.doubleValue();
        return 0.0;
    }

    public record CustomerSummary(
            Long customerId,
            long invoiceCount,
            BigDecimal revenueTtc,
            BigDecimal revenueHt,
            BigDecimal grossProfitHt,
            BigDecimal averageTicket,
            BigDecimal paymentRate,
            BigDecimal qtySold
    ) {}
}
