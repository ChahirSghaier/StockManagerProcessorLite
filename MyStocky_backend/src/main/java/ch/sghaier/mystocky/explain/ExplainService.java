package ch.sghaier.mystocky.explain;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class ExplainService {

    private final List<ExplainProvider> providers;

    public ExplainResponse getExplanation(EntityType entityType, String entityId) {
        ExplainProvider provider = providers.stream()
                .filter(p -> p.supports(entityType))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException(
                        "No explain provider found for entity type: " + entityType));

        ExplainContext context = provider.explain(entityId);

        return ExplainResponse.builder()
                .entityType(entityType.name())
                .entityId(entityId)
                .summary(context.getSummary())
                .confidence(context.getConfidence())
                .reasons(context.getReasons())
                .relatedEvents(context.getRelatedEvents())
                .build();
    }

    public String getSummary(EntityType entityType, String entityId) {
        ExplainProvider provider = providers.stream()
                .filter(p -> p.supports(entityType))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException(
                        "No explain provider found for entity type: " + entityType));

        return provider.explain(entityId).getSummary();
    }
}
