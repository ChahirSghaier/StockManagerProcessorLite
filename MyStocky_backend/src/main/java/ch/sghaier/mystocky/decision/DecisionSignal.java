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
public class DecisionSignal {

    public enum SignalType {
        ALERT,
        RECOMMENDATION,
        INSIGHT
    }

    public enum RiskLevel {
        LOW,
        MEDIUM,
        HIGH
    }

    private String label;
    private SignalType type;
    private int priority;
    private RiskLevel riskLevel;
    private String message;
    private String entityId;
    private String ruleName;

    @Builder.Default
    private List<DecisionTrace> traces = new ArrayList<>();

    public void addTrace(String key, Object value, String source) {
        if (traces == null) traces = new ArrayList<>();
        traces.add(DecisionTrace.builder()
                .key(key)
                .value(value)
                .source(source)
                .build());
    }

    public void addTrace(String key, Object value) {
        addTrace(key, value, ruleName != null ? ruleName : "unknown");
    }
}
