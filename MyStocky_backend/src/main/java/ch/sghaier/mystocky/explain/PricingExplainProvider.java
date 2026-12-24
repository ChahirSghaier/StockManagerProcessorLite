package ch.sghaier.mystocky.explain;

import ch.sghaier.mystocky.domain.entity.PricingAuditLogJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaPricingAuditLogRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class PricingExplainProvider implements ExplainProvider {

    private final JpaPricingAuditLogRepository auditLogRepo;

    @Override
    public boolean supports(EntityType entityType) {
        return entityType == EntityType.PRICING;
    }

    @Override
    public ExplainContext explain(String entityId) {
        if (entityId == null || entityId.isBlank()) {
            return ExplainContext.builder()
                    .summary("Invalid pricing audit log ID: " + entityId)
                    .confidence(ConfidenceLevel.LOW)
                    .build();
        }

        Optional<PricingAuditLogJpa> opt = auditLogRepo.findById(entityId);
        if (opt.isEmpty()) {
            return ExplainContext.builder()
                    .summary("Pricing audit log #" + entityId + " not found")
                    .confidence(ConfidenceLevel.LOW)
                    .build();
        }

        PricingAuditLogJpa log = opt.get();
        List<ExplanationItem> reasons = new ArrayList<>();
        List<String> events = new ArrayList<>();

        double drift = log.getDriftAmount() != null ? log.getDriftAmount() : 0.0;
        String direction = drift > 0 ? "supÃ©rieur" : drift < 0 ? "infÃ©rieur" : "Ã©gal";
        events.add("Computed at: " + log.getComputedAt());
        events.add("Engine version: " + log.getEngineVersion());
        if (log.getDiscountType() != null) {
            String discountInfo = "Discount: " + log.getDiscountType()
                    + " (value=" + log.getDiscountValue()
                    + ", amount=" + log.getDiscountAmount() + ")";
            events.add(discountInfo);
            reasons.add(ExplanationItem.builder()
                    .domain("DISCOUNT")
                    .message(discountInfo)
                    .source("PricingAuditLog#" + entityId)
                    .impact(ImpactLevel.MEDIUM)
                    .build());
        }
        if (log.getStageTrace() != null && !log.getStageTrace().isBlank() && !"{}".equals(log.getStageTrace().trim())) {
            events.add("Pipeline trace: " + log.getStageTrace());
        }

        if (Boolean.TRUE.equals(log.getDivergent())) {
            reasons.add(ExplanationItem.builder()
                    .domain("PRICING")
                    .message(String.format(
                            "Prix facturÃ© (%.2f) %s au prix calculÃ© (%.2f) â€” Ã©cart de %.2f (%s)",
                            log.getActualUnitPrice(), direction, log.getComputedUnitPrice(),
                            Math.abs(drift), log.getPricingSource()))
                    .source("PricingAuditLog#" + entityId)
                    .impact(ImpactLevel.HIGH)
                    .build());

            String summary = String.format(
                    "Ligne %s : %.2f vs %.2f (source: %s, drift: %.2f%%)",
                    log.getLineId(), log.getActualUnitPrice(), log.getComputedUnitPrice(),
                    log.getPricingSource(),
                    log.getDriftPercent() != null ? log.getDriftPercent() : 0.0);
            return ExplainContext.builder()
                    .reasons(reasons)
                    .relatedEvents(events)
                    .confidence(ConfidenceLevel.HIGH)
                    .summary(summary)
                    .build();
        }

        reasons.add(ExplanationItem.builder()
                .domain("PRICING")
                .message(String.format(
                        "Prix facturÃ© (%.2f) conforme au prix calculÃ© (%.2f) â€” source: %s",
                        log.getActualUnitPrice(), log.getComputedUnitPrice(), log.getPricingSource()))
                .source("PricingAuditLog#" + entityId)
                .impact(ImpactLevel.LOW)
                .build());

        return ExplainContext.builder()
                .reasons(reasons)
                .relatedEvents(events)
                .confidence(ConfidenceLevel.HIGH)
                .summary("Ligne " + log.getLineId() + " : prix conforme")
                .build();
    }
}
