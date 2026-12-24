package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.crm.CrmDashboardDTO;
import ch.sghaier.mystocky.services.CustomerAnalyticsService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/crm")
@RequiredArgsConstructor
@Slf4j
public class CrmController {

    private final CustomerAnalyticsService customerAnalyticsService;

    @GetMapping("/dashboard")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<CrmDashboardDTO> getCrmDashboard() {
        log.info("CRM dashboard request received");
        CrmDashboardDTO dashboard = customerAnalyticsService.getCrmDashboard();
        return ResponseEntity.ok(dashboard);
    }
}
