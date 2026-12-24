package ch.sghaier.mystocky.services.profiling;

import ch.sghaier.mystocky.domain.jparepo.JpaDailyFinancialFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaDailyStockFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductDailySalesFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.springframework.cache.CacheManager;
import org.springframework.stereotype.Service;

@Service
public class CacheProfilingService {

    private final CacheManager cacheManager;
    private final JpaProductDailySalesFactRepository productSalesFactRepo;
    private final JpaStockBalanceRepository stockBalanceRepo;
    private final JpaDailyFinancialFactRepository financialFactRepo;
    private final JpaDailyStockFactRepository stockFactRepo;

    public CacheProfilingService(
            CacheManager cacheManager,
            JpaProductDailySalesFactRepository productSalesFactRepo,
            JpaStockBalanceRepository stockBalanceRepo,
            JpaDailyFinancialFactRepository financialFactRepo,
            JpaDailyStockFactRepository stockFactRepo
    ) {
        this.cacheManager = cacheManager;
        this.productSalesFactRepo = productSalesFactRepo;
        this.stockBalanceRepo = stockBalanceRepo;
        this.financialFactRepo = financialFactRepo;
        this.stockFactRepo = stockFactRepo;
    }

    public List<CacheStatEntry> getCacheStats() {
        List<CacheStatEntry> entries = new ArrayList<>();
        for (String name : cacheManager.getCacheNames()) {
            var springCache = cacheManager.getCache(name);
            if (springCache != null) {
                entries.add(new CacheStatEntry(
                        name,
                        0,
                        0,
                        0,
                        0.0,
                        0,
                        0
                ));
            }
        }
        return entries;
    }

    public List<QueryProfile> profileQueries(int days) {
        LocalDate from = LocalDate.now().minusDays(Math.max(1, Math.min(days, 365)));
        List<QueryProfile> profiles = new ArrayList<>();

        timeQuery("aggregateTopSelling", () -> {
            List<Object[]> r = productSalesFactRepo.aggregateTopSelling(from);
            return r.size();
        }, profiles);

        timeQuery("aggregateRotationData", () -> {
            List<Object[]> r = productSalesFactRepo.aggregateRotationData(from);
            return r.size();
        }, profiles);

        timeQuery("aggregateProfitability", () -> {
            List<Object[]> r = productSalesFactRepo.aggregateProfitability(from);
            return r.size();
        }, profiles);

        timeQuery("findDeadStockProductIds", () -> {
            List<String> r = productSalesFactRepo.findDeadStockProductIds(from);
            return r.size();
        }, profiles);

        timeQuery("aggregateStockByProduct", () -> {
            Double r = stockBalanceRepo.aggregateStockByProduct();
            return r != null ? 1 : 0;
        }, profiles);

        timeQuery("findByFactDateBetween(financial)", () -> {
            var r = financialFactRepo.findByFactDateBetween(from, LocalDate.now());
            return r.size();
        }, profiles);

        timeQuery("findTopByOrderByFactDateDesc(stock)", () -> {
            var r = stockFactRepo.findTopByOrderByFactDateDesc();
            return r.isPresent() ? 1 : 0;
        }, profiles);

        return profiles;
    }

    private void timeQuery(String name, TimingJob job, List<QueryProfile> profiles) {
        long start = System.nanoTime();
        try {
            int rows = job.run();
            long ms = (System.nanoTime() - start) / 1_000_000;
            profiles.add(new QueryProfile(name, ms, rows));
        } catch (Exception e) {
            profiles.add(new QueryProfile(name + " (ERROR)", -1, 0));
        }
    }

    @FunctionalInterface
    private interface TimingJob {
        int run();
    }

    public record CacheStatEntry(
            String cacheName,
            long requestCount,
            long hitCount,
            long missCount,
            double hitRate,
            long evictionCount,
            long estimatedSize
    ) {}

    public record QueryProfile(
            String queryName,
            long durationMs,
            int rowCount
    ) {}
}
