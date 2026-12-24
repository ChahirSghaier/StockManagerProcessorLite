package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.services.monitoring.DecisionMetricsService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/decisions/metrics")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminDecisionMetricsController {

    private final DecisionMetricsService decisionMetrics;

    @GetMapping
    @Intent(IntentType.ADMIN)
    public ResponseEntity<DecisionMetricsService.DecisionMetricsDetailSnapshot> metrics() {
        return ResponseEntity.ok(decisionMetrics.getDetailedSnapshot());
    }
}
