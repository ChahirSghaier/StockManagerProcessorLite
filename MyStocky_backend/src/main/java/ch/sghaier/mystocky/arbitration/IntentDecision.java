package ch.sghaier.mystocky.arbitration;

import java.time.LocalDateTime;
import java.util.List;

public record IntentDecision(
        String intentId,
        String kind,
        String entityId,
        LocalDateTime timestamp,
        String correlationId,
        PriorityClass priorityClass,
        String resourceKey,
        List<String> requiredLocks,
        String payload,
        List<String> causalParents
) {
    public static IntentDecision from(String intentId, String kind, String entityId,
                                       LocalDateTime timestamp, String correlationId,
                                       PriorityClass priorityClass, String resourceKey,
                                       String payload, List<String> causalParents) {
        return new IntentDecision(intentId, kind, entityId, timestamp, correlationId,
                priorityClass, resourceKey, List.of(resourceKey), payload, causalParents);
    }
}
