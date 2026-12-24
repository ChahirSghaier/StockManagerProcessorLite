package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.dto.produit.ConsistencyReport;
import ch.sghaier.mystocky.dto.produit.DriftRecord;
import ch.sghaier.mystocky.dto.produit.RebuildReport;
import ch.sghaier.mystocky.dto.produit.ReconciliationReport;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.IntentLogService;
import ch.sghaier.mystocky.services.produit.StockBalanceRebuildService;
import ch.sghaier.mystocky.services.produit.StockConsistencyChecker;
import ch.sghaier.mystocky.services.produit.StockReconciliationService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/stock")
@RequiredArgsConstructor
public class AdminReconciliationController {

    private final StockReconciliationService reconciliationService;
    private final StockConsistencyChecker consistencyChecker;
    private final StockBalanceRebuildService rebuildService;
    private final IntentLogService intentLogService;
    private final CurrentUserProvider currentUserProvider;

    @PostMapping("/reconcile")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ReconciliationReport> reconcile(
            @RequestParam(defaultValue = "false") boolean autoHeal
    ) {
        long start = System.currentTimeMillis();
        ReconciliationReport report = autoHeal
                ? reconciliationService.reconcileAndHeal()
                : reconciliationService.reconcileAll();
        long durationMs = System.currentTimeMillis() - start;
        String userId = currentUserProvider.getCurrentUserId();
        String correlationId = "reconcile-" + start;
        intentLogService.recordIntent(
            "RECONCILIATION_EXECUTED",
            correlationId,
            "BACKEND_CONTROLLER",
            userId,
            "",
            "{\"autoHeal\":" + autoHeal + "}",
            "{\"driftsFound\":" + report.driftsFound() + ",\"autoHealed\":" + report.autoHealed() + "}",
            true,
            durationMs
        );
        return ResponseEntity.ok(report);
    }

    @PostMapping("/reconcile/heal/{productId}/{locationCode}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<DriftRecord> healOne(
            @PathVariable String productId,
            @PathVariable String locationCode
    ) {
        long start = System.currentTimeMillis();
        DriftRecord record = reconciliationService.healOne(productId, locationCode);
        long durationMs = System.currentTimeMillis() - start;
        String correlationId = productId + ":" + locationCode;
        String userId = currentUserProvider.getCurrentUserId();
        boolean success = record != null;
        intentLogService.recordIntent(
            "MANUAL_ADJUSTMENT",
            correlationId,
            "BACKEND_CONTROLLER",
            userId,
            locationCode,
            "{\"productId\":\"" + productId + "\",\"locationCode\":\"" + locationCode + "\"}",
            "{\"success\":" + success + "}",
            success,
            durationMs
        );
        if (!success) {
            return ResponseEntity.noContent().build();
        }
        return ResponseEntity.ok(record);
    }

    @GetMapping("/consistency")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<ConsistencyReport> checkConsistency() {
        ConsistencyReport report = consistencyChecker.check();
        return ResponseEntity.ok(report);
    }

    @PostMapping("/consistency/dry-run")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ConsistencyReport> dryRunRebuild() {
        ConsistencyReport report = consistencyChecker.dryRunRebuild();
        return ResponseEntity.ok(report);
    }

    @PostMapping("/consistency/rebuild")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<RebuildReport> rebuildAll() {
        long start = System.currentTimeMillis();
        RebuildReport report = rebuildService.rebuildAll();
        long durationMs = System.currentTimeMillis() - start;
        String userId = currentUserProvider.getCurrentUserId();
        intentLogService.recordIntent(
            "RECONCILIATION_EXECUTED",
            "rebuild-all-" + start,
            "BACKEND_CONTROLLER",
            userId,
            "",
            "{\"scope\":\"all\"}",
            "{\"created\":" + report.balancesCreated() + ",\"updated\":" + report.balancesUpdated() + ",\"anomalies\":" + report.nonRepairableAnomalies() + "}",
            true,
            durationMs
        );
        return ResponseEntity.ok(report);
    }

    @PostMapping("/consistency/rebuild/product/{productId}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<RebuildReport> rebuildProduct(@PathVariable String productId) {
        long start = System.currentTimeMillis();
        RebuildReport report = rebuildService.rebuildProduct(productId);
        long durationMs = System.currentTimeMillis() - start;
        String userId = currentUserProvider.getCurrentUserId();
        intentLogService.recordIntent(
            "RECONCILIATION_EXECUTED",
            "rebuild-product-" + productId + "-" + start,
            "BACKEND_CONTROLLER",
            userId,
            "",
            "{\"scope\":\"product\",\"productId\":\"" + productId + "\"}",
            "{\"rebuilt\":" + report.balancesCreated() + ",\"errors\":" + report.nonRepairableAnomalies() + "}",
            true,
            durationMs
        );
        return ResponseEntity.ok(report);
    }

    @PostMapping("/consistency/rebuild/location/{locationCode}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<RebuildReport> rebuildLocation(@PathVariable String locationCode) {
        long start = System.currentTimeMillis();
        RebuildReport report = rebuildService.rebuildLocation(locationCode);
        long durationMs = System.currentTimeMillis() - start;
        String userId = currentUserProvider.getCurrentUserId();
        intentLogService.recordIntent(
            "RECONCILIATION_EXECUTED",
            "rebuild-location-" + locationCode + "-" + start,
            "BACKEND_CONTROLLER",
            userId,
            locationCode,
            "{\"scope\":\"location\",\"locationCode\":\"" + locationCode + "\"}",
            "{\"rebuilt\":" + report.balancesCreated() + ",\"errors\":" + report.nonRepairableAnomalies() + "}",
            true,
            durationMs
        );
        return ResponseEntity.ok(report);
    }
}
