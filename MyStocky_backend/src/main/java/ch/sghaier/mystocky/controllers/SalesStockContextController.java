package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.stock.SalesStockContextResponse;
import ch.sghaier.mystocky.services.stock.SalesStockLocationResolver;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/sales")
@RequiredArgsConstructor
public class SalesStockContextController {

    private final SalesStockLocationResolver salesStockLocationResolver;

    @GetMapping("/stock-location")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<SalesStockContextResponse> getStockLocation() {
        return ResponseEntity.ok(salesStockLocationResolver.getSalesContext());
    }
}
