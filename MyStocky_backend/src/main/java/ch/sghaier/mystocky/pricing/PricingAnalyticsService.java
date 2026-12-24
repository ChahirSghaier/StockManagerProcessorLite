package ch.sghaier.mystocky.pricing;

import ch.sghaier.mystocky.domain.entity.PricingAuditLogJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaPricingAuditLogRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class PricingAnalyticsService {

    private final JpaPricingAuditLogRepository auditLogRepo;

    public PricingMetrics computeGlobalMetrics() {
        List<PricingAuditLogJpa> allLogs = auditLogRepo.findAll();
        return computeMetrics(allLogs);
    }

    public List<PricingMetrics.DivergentItem> topDivergentProducts(int limit) {
        List<PricingAuditLogJpa> allLogs = auditLogRepo.findByDivergentTrue();
        return buildTopDivergent(allLogs, true, limit);
    }

    public List<PricingMetrics.DivergentItem> topDivergentServices(int limit) {
        List<PricingAuditLogJpa> allLogs = auditLogRepo.findByDivergentTrue();
        return buildTopDivergent(allLogs, false, limit);
    }

    private PricingMetrics computeMetrics(List<PricingAuditLogJpa> logs) {
        PricingMetrics m = new PricingMetrics();
        m.setAuditedLines(logs.size());

        List<PricingAuditLogJpa> divergent = logs.stream()
                .filter(l -> Boolean.TRUE.equals(l.getDivergent()))
                .toList();
        m.setDivergentLines(divergent.size());
        m.setDivergenceRate(logs.isEmpty() ? BigDecimal.ZERO
                : BigDecimal.valueOf(divergent.size())
                        .divide(BigDecimal.valueOf(logs.size()), 4, RoundingMode.HALF_UP));

        double revenueAtRisk = divergent.stream()
                .mapToDouble(l -> Math.abs(l.getActualUnitPrice() - l.getComputedUnitPrice()) * (l.getActualTotal() / (l.getActualUnitPrice() != 0 ? l.getActualUnitPrice() : 1)))
                .sum();
        m.setRevenueAtRisk(BigDecimal.valueOf(revenueAtRisk).setScale(3, RoundingMode.HALF_UP));

        double positiveDrift = divergent.stream()
                .filter(l -> l.getDriftAmount() != null && l.getDriftAmount() > 0)
                .mapToDouble(l -> l.getDriftAmount())
                .sum();
        double negativeDrift = divergent.stream()
                .filter(l -> l.getDriftAmount() != null && l.getDriftAmount() < 0)
                .mapToDouble(l -> l.getDriftAmount())
                .sum();
        m.setTotalPositiveDrift(BigDecimal.valueOf(positiveDrift).setScale(3, RoundingMode.HALF_UP));
        m.setTotalNegativeDrift(BigDecimal.valueOf(negativeDrift).setScale(3, RoundingMode.HALF_UP));

        m.setTopDivergentProducts(buildTopDivergent(logs, true, 10));
        m.setTopDivergentServices(buildTopDivergent(logs, false, 10));

        return m;
    }

    private List<PricingMetrics.DivergentItem> buildTopDivergent(List<PricingAuditLogJpa> logs, boolean products, int limit) {
        Map<String, List<PricingAuditLogJpa>> grouped = new HashMap<>();
        for (PricingAuditLogJpa l : logs) {
            if (!Boolean.TRUE.equals(l.getDivergent())) continue;
            String key = products ? l.getProductId() : l.getServiceCode();
            if (key == null || key.isBlank()) continue;
            grouped.computeIfAbsent(key, k -> new ArrayList<>()).add(l);
        }
        return grouped.entrySet().stream()
                .map(e -> {
                    double totalDrift = e.getValue().stream()
                            .mapToDouble(l -> l.getDriftAmount() != null ? Math.abs(l.getDriftAmount()) : 0.0)
                            .sum();
                    return new PricingMetrics.DivergentItem(
                            e.getKey(), e.getKey(), e.getValue().size(),
                            BigDecimal.valueOf(totalDrift).setScale(3, RoundingMode.HALF_UP));
                })
                .sorted(Comparator.<PricingMetrics.DivergentItem, Long>comparing(PricingMetrics.DivergentItem::count).reversed())
                .limit(limit)
                .toList();
    }
}
