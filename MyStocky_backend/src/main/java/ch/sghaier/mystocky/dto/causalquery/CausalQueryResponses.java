package ch.sghaier.mystocky.dto.causalquery;

import ch.sghaier.mystocky.arbitration.StateReconstructor.CausalExplanationEntry;
import ch.sghaier.mystocky.dto.causal.CausalGraph;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public final class CausalQueryResponses {

    public record WhyResponse(
            String query,
            LocalDateTime from,
            LocalDateTime to,
            String productId,
            Map<String, Double> snapshotBefore,
            Map<String, Double> snapshotAfter,
            Map<String, Double> delta,
            List<CausalExplanationEntry> causalExplanation,
            String formula
    ) {}

    public record WhatCausedResponse(
            String query,
            String productId,
            double deltaAtEvent,
            LocalDateTime atTime,
            List<CausalRootEntry> rootIntents,
            String terminationReason
    ) {}

    public record CausalRootEntry(
            String intentId,
            String intentKind,
            double effect,
            String edgeType,
            String linkedTo
    ) {}

    public record WhoOverruledResponse(
            String query,
            String targetIntentId,
            String targetIntentKind,
            List<CompetingIntent> competingIntents,
            String resolution
    ) {}

    public record CompetingIntent(
            String intentId,
            String intentKind,
            String priorityClass,
            String edgeType
    ) {}

    public record TracePathResponse(
            String query,
            String rootId,
            CausalGraph graph
    ) {}

    public record EffectAtResponse(
            String query,
            String productId,
            LocalDateTime atTime,
            double stockState,
            List<AppliedIntent> appliedIntents,
            double compensatedDelta
    ) {}

    public record AppliedIntent(
            String intentId,
            String intentKind,
            String movementId,
            double quantity,
            String movementType
    ) {}

    private CausalQueryResponses() {}
}
