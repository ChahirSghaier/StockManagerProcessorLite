package ch.sghaier.mystocky.arbitration;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public record CausalDiffResponse(
        LocalDateTime from,
        LocalDateTime to,
        Map<String, SnapshotDiff> snapshotDiff,
        List<StateReconstructor.CausalExplanationEntry> causalExplanation,
        String netComputation
) {
    public record SnapshotDiff(String productId, double delta) {}
}
