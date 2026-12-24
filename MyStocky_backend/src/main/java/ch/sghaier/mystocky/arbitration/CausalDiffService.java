package ch.sghaier.mystocky.arbitration;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class CausalDiffService {

    private final StateReconstructor reconstructor;

    public CausalDiffResponse diff(LocalDateTime from, LocalDateTime to) {
        Map<String, Double> stateAtFrom = reconstructor.reconstructAt(from);
        Map<String, Double> stateAtTo = reconstructor.reconstructAt(to);

        Map<String, CausalDiffResponse.SnapshotDiff> diffs = new LinkedHashMap<>();
        for (String productId : stateAtTo.keySet()) {
            double before = stateAtFrom.getOrDefault(productId, 0.0);
            double after = stateAtTo.get(productId);
            double delta = after - before;
            if (delta != 0.0) {
                diffs.put(productId, new CausalDiffResponse.SnapshotDiff(productId, delta));
            }
        }

        List<StateReconstructor.CausalExplanationEntry> explanation = reconstructor.buildExplanation(from, to);
        String formula = reconstructor.buildFormula(explanation);

        return new CausalDiffResponse(from, to, diffs, explanation, formula);
    }
}
