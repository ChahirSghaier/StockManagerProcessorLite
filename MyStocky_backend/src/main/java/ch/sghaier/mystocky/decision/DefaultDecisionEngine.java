package ch.sghaier.mystocky.decision;

import ch.sghaier.mystocky.decision.DecisionSignal.SignalType;
import ch.sghaier.mystocky.explain.CrossDomainExplainResponse;
import ch.sghaier.mystocky.services.monitoring.DecisionMetricsService;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class DefaultDecisionEngine implements DecisionEngine {

    private final List<DecisionRule> rules;
    private final DecisionMetricsService decisionMetrics;

    @Override
    public DecisionResponse evaluate(CrossDomainExplainResponse crossDomainResponse) {
        Instant start = Instant.now();
        if (crossDomainResponse == null) {
            return emptyResponse("unknown", "unknown");
        }

        GraphContext context = new GraphContext(crossDomainResponse);
        String entityType = crossDomainResponse.getEntityType();
        String entityId = crossDomainResponse.getEntityId();

        List<DecisionSignal> allSignals = new ArrayList<>();
        List<String> evaluatedRules = new ArrayList<>();

        for (DecisionRule rule : rules) {
            if (rule.supports(entityType)) {
                String ruleName = rule.getClass().getSimpleName();
                evaluatedRules.add(ruleName);
                try {
                    List<DecisionSignal> signals = rule.evaluate(context);
                    if (signals != null && !signals.isEmpty()) {
                        for (DecisionSignal s : signals) {
                            if (s.getEntityId() == null) s.setEntityId(entityId);
                            if (s.getRuleName() == null) s.setRuleName(ruleName);
                        }
                        allSignals.addAll(signals);
                    }
                } catch (Exception e) {
                    // rule failed silently — skip
                }
            }
        }

        List<DecisionSignal> sorted = allSignals.stream()
                .sorted(Comparator.comparingInt(DecisionSignal::getPriority)
                        .thenComparing((a, b) -> b.getRiskLevel().ordinal() - a.getRiskLevel().ordinal()))
                .collect(Collectors.toList());

        boolean hasAlerts = sorted.stream()
                .anyMatch(s -> s.getType() == SignalType.ALERT);
        boolean hasRecommendations = sorted.stream()
                .anyMatch(s -> s.getType() == SignalType.RECOMMENDATION);

        long latencyMs = Duration.between(start, Instant.now()).toMillis();
        decisionMetrics.recordEvaluation(entityType, entityId, evaluatedRules, sorted, latencyMs);

        return DecisionResponse.builder()
                .entityType(entityType)
                .entityId(entityId)
                .signals(sorted)
                .signalCount(sorted.size())
                .hasAlerts(hasAlerts)
                .hasRecommendations(hasRecommendations)
                .build();
    }

    @Override
    public List<String> getActiveRules() {
        return rules.stream()
                .map(r -> r.getClass().getSimpleName())
                .collect(Collectors.toList());
    }

    private DecisionResponse emptyResponse(String entityType, String entityId) {
        return DecisionResponse.builder()
                .entityType(entityType)
                .entityId(entityId)
                .signalCount(0)
                .hasAlerts(false)
                .hasRecommendations(false)
                .build();
    }
}
