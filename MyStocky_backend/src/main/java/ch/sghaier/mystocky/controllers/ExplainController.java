package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.decision.DecisionEngine;
import ch.sghaier.mystocky.decision.DecisionResponse;
import ch.sghaier.mystocky.decision.DecisionSignal;
import ch.sghaier.mystocky.decision.DecisionSignal.RiskLevel;
import ch.sghaier.mystocky.decision.DecisionTimelineChange;
import ch.sghaier.mystocky.decision.DecisionTimelineResponse;
import ch.sghaier.mystocky.explain.CrossDomainExplainResponse;
import ch.sghaier.mystocky.explain.CrossDomainExplainService;
import ch.sghaier.mystocky.explain.DecisionContext;
import ch.sghaier.mystocky.explain.EntityType;
import ch.sghaier.mystocky.explain.ExplainResponse;
import ch.sghaier.mystocky.explain.ExplainService;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/explain")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class ExplainController {

    private final ExplainService explainService;
    private final CrossDomainExplainService crossDomainExplainService;
    private final DecisionEngine decisionEngine;

    @GetMapping("/{entityType}/{entityId}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<ExplainResponse> explain(
            @PathVariable String entityType,
            @PathVariable String entityId) {
        EntityType type;
        try {
            type = EntityType.valueOf(entityType.toUpperCase());
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.ok(explainService.getExplanation(type, entityId));
    }

    @GetMapping("/cross-domain/{entityType}/{entityId}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<CrossDomainExplainResponse> crossDomainExplain(
            @PathVariable String entityType,
            @PathVariable String entityId) {
        EntityType type;
        try {
            type = EntityType.valueOf(entityType.toUpperCase());
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        }
        return crossDomainExplainService.explainSafe(entityId, type)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.internalServerError().build());
    }

    @GetMapping("/decision/{entityType}/{entityId}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<DecisionResponse> decide(
            @PathVariable String entityType,
            @PathVariable String entityId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate asOf) {
        EntityType type;
        try {
            type = EntityType.valueOf(entityType.toUpperCase());
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        }
        DecisionContext ctx = new DecisionContext(asOf);
        return crossDomainExplainService.explainSafe(entityId, type, ctx)
                .map(cross -> ResponseEntity.ok(decisionEngine.evaluate(cross)))
                .orElse(ResponseEntity.internalServerError().build());
    }

    @GetMapping("/decision/{entityType}/{entityId}/timeline")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<DecisionTimelineResponse> timeline(
            @PathVariable String entityType,
            @PathVariable String entityId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        EntityType type;
        try {
            type = EntityType.valueOf(entityType.toUpperCase());
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        }

        DecisionResponse fromResponse = crossDomainExplainService
                .explainSafe(entityId, type, new DecisionContext(from))
                .map(decisionEngine::evaluate)
                .orElse(null);

        DecisionResponse toResponse = crossDomainExplainService
                .explainSafe(entityId, type, new DecisionContext(to))
                .map(decisionEngine::evaluate)
                .orElse(null);

        if (fromResponse == null || toResponse == null) {
            return ResponseEntity.internalServerError().build();
        }

        Map<String, DecisionSignal> fromSignals = fromResponse.getSignals().stream()
                .collect(Collectors.toMap(DecisionSignal::getLabel, s -> s));
        Map<String, DecisionSignal> toSignals = toResponse.getSignals().stream()
                .collect(Collectors.toMap(DecisionSignal::getLabel, s -> s));

        List<DecisionTimelineChange> changes = new ArrayList<>();
        int appeared = 0, disappeared = 0, escalated = 0, deEscalated = 0, unchanged = 0;

        for (DecisionSignal toSig : toResponse.getSignals()) {
            DecisionSignal fromSig = fromSignals.get(toSig.getLabel());
            if (fromSig == null) {
                changes.add(buildChange(toSig, null, toSig.getRiskLevel(), "APPEARED", true));
                appeared++;
            } else if (fromSig.getRiskLevel() != toSig.getRiskLevel()) {
                boolean isEscalated = toSig.getRiskLevel().ordinal() > fromSig.getRiskLevel().ordinal();
                changes.add(buildChange(toSig, fromSig.getRiskLevel(), toSig.getRiskLevel(),
                        isEscalated ? "ESCALATED" : "DE_ESCALATED", false));
                if (isEscalated) escalated++;
                else deEscalated++;
            } else {
                unchanged++;
            }
        }

        for (DecisionSignal fromSig : fromResponse.getSignals()) {
            if (!toSignals.containsKey(fromSig.getLabel())) {
                changes.add(buildChange(fromSig, fromSig.getRiskLevel(), null, "DISAPPEARED", false));
                disappeared++;
            }
        }

        return ResponseEntity.ok(DecisionTimelineResponse.builder()
                .entityType(type.name())
                .entityId(entityId)
                .fromDate(from.toString())
                .toDate(to.toString())
                .changes(changes)
                .appearedCount(appeared)
                .disappearedCount(disappeared)
                .escalatedCount(escalated)
                .deEscalatedCount(deEscalated)
                .unchangedCount(unchanged)
                .build());
    }

    private DecisionTimelineChange buildChange(DecisionSignal signal,
            RiskLevel prevRisk, RiskLevel currRisk, String type, boolean isNew) {
        return DecisionTimelineChange.builder()
                .label(signal.getLabel())
                .changeType(type)
                .previousRisk(prevRisk)
                .currentRisk(currRisk)
                .message(signal.getMessage())
                .ruleName(signal.getRuleName())
                .isNew(isNew)
                .build();
    }
}
