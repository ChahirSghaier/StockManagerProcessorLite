package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.dto.audit.DomainUnitAuditReport;
import ch.sghaier.mystocky.services.stock.UnitAuditService;
import ch.sghaier.mystocky.services.stock.UnitCodeBackfillService;
import ch.sghaier.mystocky.services.stock.UnitCodeBackfillService.BackfillResult;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/stock/units")
@RequiredArgsConstructor
public class AdminStockUnitController {

    private final UnitAuditService unitAuditService;
    private final UnitCodeBackfillService unitCodeBackfillService;

    @GetMapping("/audit")
    @Intent(IntentType.PROJECTION)
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<DomainUnitAuditReport> runAudit() {
        DomainUnitAuditReport report = unitAuditService.runDomainAudit();
        return ResponseEntity.ok(report);
    }

    @PostMapping("/backfill/dry-run")
    @Intent(IntentType.MUTATION)
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<BackfillResult> dryRunBackfill() {
        return ResponseEntity.ok(unitCodeBackfillService.dryRun());
    }

    @PostMapping("/backfill/execute")
    @Intent(IntentType.MUTATION)
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<BackfillResult> executeBackfill() {
        return ResponseEntity.ok(unitCodeBackfillService.execute());
    }

    @GetMapping("/backfill-status")
    @Intent(IntentType.PROJECTION)
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> backfillStatus() {
        BackfillResult dry = unitCodeBackfillService.dryRun();
        Map<String, Object> status = new LinkedHashMap<>();
        status.put("movementTotal", dry.getMovementTotal());
        status.put("movementAlreadyOk", dry.getMovementAlreadyOk());
        status.put("movementNullUnitCode", dry.getMovementUpdated());
        status.put("movementCoverage", dry.movementCoverage());
        status.put("unknownUnitCount", dry.getUnknown());
        if (!dry.getUnknownUnits().isEmpty()) {
            status.put("unknownUnitDetails", dry.getUnknownUnits());
        }
        return ResponseEntity.ok(status);
    }
}
