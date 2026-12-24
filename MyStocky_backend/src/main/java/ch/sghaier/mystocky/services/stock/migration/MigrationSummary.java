package ch.sghaier.mystocky.services.stock.migration;

import java.util.Map;

public record MigrationSummary(
    int total,
    int certain,
    int heuristic,
    int failed,
    Map<String, Integer> certainByType,
    Map<String, Integer> heuristicByType,
    Map<String, Integer> failedByType
) {
    public double failRate() {
        return total == 0 ? 0.0 : (double) failed / total;
    }
}
