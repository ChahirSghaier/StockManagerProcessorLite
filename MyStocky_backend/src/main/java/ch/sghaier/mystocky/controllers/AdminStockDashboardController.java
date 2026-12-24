package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.stock.WarehouseSummaryResponse;
import ch.sghaier.mystocky.services.stock.StockLocationDashboardService;
import lombok.RequiredArgsConstructor;
import io.swagger.v3.oas.annotations.Hidden;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/stock")
@RequiredArgsConstructor
public class AdminStockDashboardController {

    private final StockLocationDashboardService dashboardService;

    @Hidden
    @GetMapping("/warehouses/{warehouseId}/summary")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<WarehouseSummaryResponse> getWarehouseSummary(@PathVariable String warehouseId) {
        return ResponseEntity.ok(dashboardService.getWarehouseSummary(warehouseId));
    }
}
