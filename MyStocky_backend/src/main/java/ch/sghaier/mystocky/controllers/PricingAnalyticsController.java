package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.pricing.PricingAnalyticsService;
import ch.sghaier.mystocky.pricing.PricingMetrics;
import ch.sghaier.mystocky.services.CompanyConfigService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/pricing-analytics")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class PricingAnalyticsController {

    private final PricingAnalyticsService analyticsService;
    private final CompanyConfigService companyConfigService;

    @GetMapping("/summary")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PricingMetrics> summary() {
        return ResponseEntity.ok(analyticsService.computeGlobalMetrics());
    }

    @GetMapping("/products")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<PricingMetrics.DivergentItem>> topProducts(
            @RequestParam(defaultValue = "10") int limit) {
        return ResponseEntity.ok(analyticsService.topDivergentProducts(limit));
    }

    @GetMapping("/services")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<PricingMetrics.DivergentItem>> topServices(
            @RequestParam(defaultValue = "10") int limit) {
        return ResponseEntity.ok(analyticsService.topDivergentServices(limit));
    }

    @GetMapping("/dashboard")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PricingDashboardResponse> dashboard() {
        PricingMetrics metrics = analyticsService.computeGlobalMetrics();
        List<PricingMetrics.DivergentItem> products = analyticsService.topDivergentProducts(10);
        List<PricingMetrics.DivergentItem> services = analyticsService.topDivergentServices(10);
        return ResponseEntity.ok(new PricingDashboardResponse(metrics, products, services, companyConfigService.getCurrency()));
    }

    private record PricingDashboardResponse(
            PricingMetrics metrics,
            List<PricingMetrics.DivergentItem> products,
            List<PricingMetrics.DivergentItem> services,
            String currencyCode
    ) {}
}
