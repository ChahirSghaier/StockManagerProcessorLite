package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.service.ServiceRevenueDTO;
import ch.sghaier.mystocky.dto.service.ServiceRevenueSummaryDTO;
import ch.sghaier.mystocky.dto.service.ServiceRevenueTrendDTO;
import ch.sghaier.mystocky.services.ServiceRevenueService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/admin/services/revenue")
@RequiredArgsConstructor
public class ServiceRevenueController {

    private final ServiceRevenueService service;

    @GetMapping("/summary")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<ServiceRevenueSummaryDTO> getSummary() {
        return ResponseEntity.ok(service.getRevenueSummary());
    }

    @GetMapping("/top")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<ServiceRevenueDTO>> getTopServices(
            @RequestParam(defaultValue = "5") int limit
    ) {
        return ResponseEntity.ok(service.getTopServices(limit));
    }

    @GetMapping("/trend")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<ServiceRevenueTrendDTO>> getTrend(
            @RequestParam(defaultValue = "12") int months
    ) {
        return ResponseEntity.ok(service.getRevenueTrend(months));
    }
}
