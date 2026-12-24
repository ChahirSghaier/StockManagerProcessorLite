package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.DailyStockFactJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaDailyFinancialFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaDailyStockFactRepository;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Service
@Transactional(readOnly = true)
public class StockFactQueryService {

    private static final int SCALE = 3;

    private final JpaDailyStockFactRepository stockFactRepo;
    private final JpaDailyFinancialFactRepository financialFactRepo;

    public StockFactQueryService(
            JpaDailyStockFactRepository stockFactRepo,
            JpaDailyFinancialFactRepository financialFactRepo
    ) {
        this.stockFactRepo = stockFactRepo;
        this.financialFactRepo = financialFactRepo;
    }

    @Cacheable("stockFacts")
    public Optional<DailyStockFactJpa> getStockFact(LocalDate date) {
        return stockFactRepo.findByFactDate(date);
    }

    @Cacheable(value = "stockFacts", key = "#root.methodName")
    public Optional<DailyStockFactJpa> getLatestStockFact() {
        return stockFactRepo.findTopByOrderByFactDateDesc();
    }

    @Cacheable(value = "stockFacts", key = "#root.methodName")
    public boolean hasStockFacts() {
        return stockFactRepo.count() > 0;
    }

    @Cacheable(value = "stockFacts", key = "#root.methodName")
    public Double estimateStockCoverageDays() {
        Optional<DailyStockFactJpa> latestStock = stockFactRepo.findTopByOrderByFactDateDesc();
        if (latestStock.isEmpty()) return null;

        BigDecimal stockValueHt = BigDecimal.valueOf(latestStock.get().getStockValueHt() != null ? latestStock.get().getStockValueHt() : 0.0);
        if (stockValueHt.compareTo(BigDecimal.ZERO) <= 0) return null;

        LocalDate today = LocalDate.now();
        LocalDate from = today.minusDays(30);
        List<ch.sghaier.mystocky.domain.entity.DailyFinancialFactJpa> facts = financialFactRepo.findByFactDateBetween(from, today);

        BigDecimal costHtSum = facts.stream()
                .map(f -> BigDecimal.valueOf(f.getCostHt() != null ? f.getCostHt() : 0.0))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        if (costHtSum.compareTo(BigDecimal.ZERO) <= 0) return null;

        long window = Math.min(Math.max(facts.size(), 1), 30);
        BigDecimal avgDailyCost = costHtSum.divide(BigDecimal.valueOf(window), SCALE, RoundingMode.HALF_UP);
        return stockValueHt.divide(avgDailyCost, SCALE, RoundingMode.HALF_UP).doubleValue();
    }
}
