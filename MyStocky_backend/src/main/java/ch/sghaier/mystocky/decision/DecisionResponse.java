package ch.sghaier.mystocky.decision;

import java.util.ArrayList;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DecisionResponse {
    private String entityType;
    private String entityId;

    @Builder.Default
    private List<DecisionSignal> signals = new ArrayList<>();

    private int signalCount;
    private boolean hasAlerts;
    private boolean hasRecommendations;
}
