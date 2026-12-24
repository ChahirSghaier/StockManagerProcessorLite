package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.dto.system.CausalHealthReport;
import ch.sghaier.mystocky.dto.system.IntentCoverageReport;
import ch.sghaier.mystocky.services.CausalIntegrityService;
import ch.sghaier.mystocky.services.IntentCoverageService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/system/health")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class SystemHealthController {

    private final CausalIntegrityService causalIntegrityService;
    private final IntentCoverageService intentCoverageService;

    @GetMapping("/causal")
    @Intent(IntentType.SYSTEM)
    public ResponseEntity<CausalHealthReport> causalHealth() {
        return ResponseEntity.ok(causalIntegrityService.check());
    }

    @GetMapping("/coverage")
    @Intent(IntentType.SYSTEM)
    public ResponseEntity<IntentCoverageReport> intentCoverage() {
        return ResponseEntity.ok(intentCoverageService.generateReport());
    }
}
