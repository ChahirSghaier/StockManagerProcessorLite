package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.produit.StockBalancePerLocationResponse;
import ch.sghaier.mystocky.dto.produit.StockBalanceSummaryResponse;
import ch.sghaier.mystocky.services.produit.StockBalanceQueryService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/stock/balances")
@RequiredArgsConstructor
public class StockBalanceController {

    private final StockBalanceQueryService stockBalanceQueryService;

    @GetMapping("/summary")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<StockBalanceSummaryResponse> getSummary() {
        return ResponseEntity.ok(stockBalanceQueryService.getSummary());
    }

    @GetMapping("/per-location")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<StockBalancePerLocationResponse>> getPerLocationSummary() {
        return ResponseEntity.ok(stockBalanceQueryService.getPerLocationSummary());
    }

    @GetMapping("/product/{productId}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<?> findByProductId(@PathVariable String productId) {
        return ResponseEntity.ok(stockBalanceQueryService.findByProductId(productId));
    }

    @GetMapping("/location/{locationCode}")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<?> findByLocationCode(@PathVariable String locationCode) {
        return ResponseEntity.ok(stockBalanceQueryService.findByLocationCode(locationCode));
    }
}
