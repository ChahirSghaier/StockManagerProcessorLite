package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.internal.StockMutationTraceGraph.WriteTrace;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Component
@RequiredArgsConstructor
public class MutationCoverageIndex {

    private static final int SAMPLE_SIZE = 500;

    private final StockMutationTraceGraph traceGraph;

    public CoverageReport compute() {
        List<WriteTrace> samples = traceGraph.getRecentTraces(SAMPLE_SIZE);
        if (samples.isEmpty()) {
            return new CoverageReport(0, 0, 1.0, Map.of(), List.of());
        }

        long classified = 0;
        long unknown = 0;
        Map<WritePathCategory, Long> byCategory = new LinkedHashMap<>();
        Map<String, Long> unknownCallers = new LinkedHashMap<>();

        for (WriteTrace t : samples) {
            byCategory.merge(t.category(), 1L, Long::sum);
            if (t.category() == WritePathCategory.UNKNOWN_WRITE) {
                unknown++;
                String caller = t.callerClass() + "." + t.callerMethod();
                unknownCallers.merge(caller.isEmpty() ? "unknown" : caller, 1L, Long::sum);
            } else {
                classified++;
            }
        }

        double ratio = (classified + unknown) > 0 ? (double) classified / (classified + unknown) : 1.0;

        List<Map.Entry<String, Long>> topUnknown = unknownCallers.entrySet().stream()
            .sorted(Map.Entry.<String, Long>comparingByValue().reversed())
            .limit(10)
            .collect(Collectors.toList());

        return new CoverageReport(classified, unknown, ratio, byCategory, topUnknown);
    }

    public record CoverageReport(
        long classifiedCount,
        long unknownCount,
        double coverageRatio,
        Map<WritePathCategory, Long> byCategory,
        List<Map.Entry<String, Long>> topUnknownCallers
    ) {}
}
