package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.dashboard.DashboardAggregateResponse;
import ch.sghaier.mystocky.dto.dashboard.DashboardEstimativePlanResponse;
import ch.sghaier.mystocky.dto.dashboard.DashboardResponse;
import ch.sghaier.mystocky.dto.dashboard.EInvoiceComplianceHealthResponse;
import ch.sghaier.mystocky.dto.dashboard.ProductProfitabilityDTO;
import ch.sghaier.mystocky.dto.dashboard.SettlementPriorityInvoiceResponse;
import ch.sghaier.mystocky.dto.dashboard.StockHealthDTO;
import ch.sghaier.mystocky.dto.stock.AbcAnalysisResponse;
import ch.sghaier.mystocky.dto.stock.DeadStockDTO;
import ch.sghaier.mystocky.dto.stock.ProductHealthScoreDTO;
import ch.sghaier.mystocky.dto.stock.ProductRotationDTO;
import ch.sghaier.mystocky.dto.stock.RecommendationResponse;
import ch.sghaier.mystocky.services.DashboardAggregateService;
import ch.sghaier.mystocky.services.DashboardComplianceService;
import ch.sghaier.mystocky.services.DashboardFinancialService;
import ch.sghaier.mystocky.services.DashboardStockHealthService;
import ch.sghaier.mystocky.services.IDashboardService;
import ch.sghaier.mystocky.services.ProductAnalyticsQueryService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/dashboard")
@RequiredArgsConstructor
@Slf4j
@CrossOrigin(origins = "*", maxAge = 3600)
public class DashboardController {

    private final IDashboardService dashboardService;
    private final DashboardAggregateService dashboardAggregateService;
    private final DashboardComplianceService dashboardComplianceService;
    private final DashboardFinancialService dashboardFinancialService;
    private final DashboardStockHealthService dashboardStockHealthService;
    private final ProductAnalyticsQueryService productAnalyticsQueryService;

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<DashboardResponse> getDashboardData() {
        log.info("Dashboard request received");
        DashboardResponse response = dashboardService.getDashboardData();
        return ResponseEntity.ok(response);
    }

    @GetMapping("/aggregate")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<DashboardAggregateResponse> getAggregate(
            @RequestParam(name = "period", required = false) String period
    ) {
        DashboardAggregateResponse response = dashboardAggregateService.getAggregate(period);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/statistics")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<DashboardResponse> getStatistics() {
        DashboardResponse response = dashboardService.getStatistics();
        return ResponseEntity.ok(response);
    }

    @GetMapping("/activities")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<DashboardResponse> getRecentActivities(
            @RequestParam(name = "limit", defaultValue = "20") int limit
    ) {
        DashboardResponse response = dashboardService.getRecentActivities(limit);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/activities/{limit}")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<DashboardResponse> getRecentActivitiesByPath(@PathVariable int limit) {
        DashboardResponse response = dashboardService.getRecentActivities(limit);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/estimative-plan")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<DashboardEstimativePlanResponse> getEstimativePlan(
            @RequestParam(name = "horizonMonths", defaultValue = "3") int horizonMonths
    ) {
        DashboardEstimativePlanResponse response = dashboardService.getEstimativePlan(horizonMonths);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/settlement-priorities")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<SettlementPriorityInvoiceResponse>> getSettlementPriorities(
            @RequestParam(name = "limit", defaultValue = "5") int limit,
            @RequestParam(name = "period", required = false) String period,
            @RequestParam(name = "periode", required = false) String periode
    ) {
        List<SettlementPriorityInvoiceResponse> response = dashboardComplianceService.getSettlementPriorities(
                limit,
                firstNotBlank(period, periode)
        );
        return ResponseEntity.ok(response);
    }

    @GetMapping({"/einvoice-compliance-health", "/einvoice-compliance"})
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<EInvoiceComplianceHealthResponse> getEInvoiceComplianceHealth(
            @RequestParam(name = "period", required = false) String period,
            @RequestParam(name = "periode", required = false) String periode
    ) {
        EInvoiceComplianceHealthResponse response = dashboardComplianceService.getEInvoiceComplianceHealth(
                firstNotBlank(period, periode)
        );
        return ResponseEntity.ok(response);
    }

    @GetMapping("/product-profitability")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<ProductProfitabilityDTO>> getProductProfitabilityRanking(
            @RequestParam(name = "limit", defaultValue = "10") int limit
    ) {
        List<ProductProfitabilityDTO> response = dashboardFinancialService.getProductProfitabilityRanking(limit);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/stock-health")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<StockHealthDTO> getStockHealth() {
        StockHealthDTO response = dashboardStockHealthService.getStockHealth();
        return ResponseEntity.ok(response);
    }

    @GetMapping("/rotation-stock")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<ProductRotationDTO>> getRotationStock(
            @RequestParam(defaultValue = "90") int days,
            @RequestParam(defaultValue = "50") int limit
    ) {
        return ResponseEntity.ok(productAnalyticsQueryService.getProductRotation(days, limit));
    }

    @GetMapping("/dead-stock")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<DeadStockDTO>> getDeadStock(
            @RequestParam(defaultValue = "90") int days
    ) {
        return ResponseEntity.ok(productAnalyticsQueryService.getDeadStock(days));
    }

    @GetMapping("/abc-analysis")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<AbcAnalysisResponse> getAbcAnalysis(
            @RequestParam(defaultValue = "90") int days
    ) {
        return ResponseEntity.ok(productAnalyticsQueryService.getAbcAnalysis(days));
    }

    @GetMapping("/product-health")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<ch.sghaier.mystocky.dto.PagedResponse<ProductHealthScoreDTO>> getProductHealth(
            @RequestParam(defaultValue = "90") int days,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int pageSize
    ) {
        return ResponseEntity.ok(productAnalyticsQueryService.getProductHealthScoresPaged(days, page, pageSize));
    }

    @GetMapping("/recommendations")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<RecommendationResponse> getRecommendations(
            @RequestParam(defaultValue = "90") int days
    ) {
        return ResponseEntity.ok(productAnalyticsQueryService.getRecommendations(days));
    }

    private String firstNotBlank(String primary, String fallback) {
        if (primary != null && !primary.isBlank()) {
            return primary;
        }
        return fallback;
    }
}
