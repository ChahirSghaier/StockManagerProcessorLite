package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.dashboard.RevenuePointDTO;
import ch.sghaier.mystocky.domain.entity.DailyFinancialFactJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaDailyFinancialFactRepository;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Service
@Transactional(readOnly = true)
public class FinancialFactQueryService {

    private static final int SCALE = 3;

    private final JpaDailyFinancialFactRepository financialFactRepo;

    public FinancialFactQueryService(JpaDailyFinancialFactRepository financialFactRepo) {
        this.financialFactRepo = financialFactRepo;
    }

    public Optional<DailyFinancialFactJpa> getFinancialFact(LocalDate date) {
        return financialFactRepo.findByFactDate(date);
    }

    @Cacheable("financialFacts")
    public List<DailyFinancialFactJpa> getFinancialFacts(LocalDate from, LocalDate to) {
        return financialFactRepo.findByFactDateBetween(from, to);
    }

    @Cacheable(value = "financialFacts", key = "#root.methodName")
    public Optional<LocalDate> getEarliestFactDate() {
        return financialFactRepo.findTopByOrderByFactDateAsc()
                .map(DailyFinancialFactJpa::getFactDate);
    }

    @Cacheable(value = "financialFacts", key = "#root.methodName")
    public Optional<LocalDate> getLatestFactDate() {
        return financialFactRepo.findTopByOrderByFactDateDesc()
                .map(DailyFinancialFactJpa::getFactDate);
    }

    @Cacheable(value = "financialFacts", key = "#root.methodName")
    public boolean hasFinancialFacts() {
        return financialFactRepo.count() > 0;
    }

    public BigDecimal sumRevenueTtc(LocalDate from, LocalDate to) {
        return getFinancialFacts(from, to).stream()
                .map(f -> BigDecimal.valueOf(f.getRevenueTtc() != null ? f.getRevenueTtc() : 0.0))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal sumRevenueHt(LocalDate from, LocalDate to) {
        return getFinancialFacts(from, to).stream()
                .map(f -> BigDecimal.valueOf(f.getRevenueHt() != null ? f.getRevenueHt() : 0.0))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal sumGrossProfitHt(LocalDate from, LocalDate to) {
        return getFinancialFacts(from, to).stream()
                .map(f -> BigDecimal.valueOf(f.getGrossProfitHt() != null ? f.getGrossProfitHt() : 0.0))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal sumVatAmount(LocalDate from, LocalDate to) {
        return getFinancialFacts(from, to).stream()
                .map(f -> BigDecimal.valueOf(f.getVatAmount() != null ? f.getVatAmount() : 0.0))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal sumCostHt(LocalDate from, LocalDate to) {
        return getFinancialFacts(from, to).stream()
                .map(f -> BigDecimal.valueOf(f.getCostHt() != null ? f.getCostHt() : 0.0))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public int sumInvoiceCount(LocalDate from, LocalDate to) {
        return getFinancialFacts(from, to).stream()
                .mapToInt(f -> f.getInvoiceCount() != null ? f.getInvoiceCount() : 0)
                .sum();
    }

    public int sumPaidInvoiceCount(LocalDate from, LocalDate to) {
        return getFinancialFacts(from, to).stream()
                .mapToInt(f -> f.getPaidInvoiceCount() != null ? f.getPaidInvoiceCount() : 0)
                .sum();
    }

    public BigDecimal averageTicketTtc(LocalDate from, LocalDate to) {
        BigDecimal revenue = sumRevenueTtc(from, to);
        int paidCount = sumPaidInvoiceCount(from, to);
        if (paidCount == 0) return BigDecimal.ZERO;
        return revenue.divide(BigDecimal.valueOf(paidCount), SCALE, RoundingMode.HALF_UP);
    }

    public double paymentRate(LocalDate from, LocalDate to) {
        int total = sumInvoiceCount(from, to);
        int paid = sumPaidInvoiceCount(from, to);
        if (total == 0) return 0.0;
        return (double) paid / total * 100.0;
    }

    @Cacheable("financialFacts")
    public List<RevenuePointDTO> getRevenueChart(int days) {
        LocalDate today = LocalDate.now();
        LocalDate from = today.minusDays(days);
        List<DailyFinancialFactJpa> facts = financialFactRepo.findByFactDateBetween(from, today);

        List<RevenuePointDTO> chart = new ArrayList<>();
        for (DailyFinancialFactJpa fact : facts) {
            chart.add(RevenuePointDTO.builder()
                    .date(fact.getFactDate())
                    .value(BigDecimal.valueOf(fact.getRevenueTtc() != null ? fact.getRevenueTtc() : 0.0))
                    .build());
        }
        return chart;
    }
}
