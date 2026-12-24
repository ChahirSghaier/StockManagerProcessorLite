package ch.sghaier.mystocky.decision;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DecisionTimelineChange {
    private String label;
    private String changeType;
    private DecisionSignal.RiskLevel previousRisk;
    private DecisionSignal.RiskLevel currentRisk;
    private String message;
    private String ruleName;
    private boolean isNew;
}
