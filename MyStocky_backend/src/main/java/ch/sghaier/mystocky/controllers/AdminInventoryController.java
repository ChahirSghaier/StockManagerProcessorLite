package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.stock.InventoryAdjustmentRequest;
import ch.sghaier.mystocky.dto.stock.InventoryAdjustmentResponse;
import ch.sghaier.mystocky.dto.stock.InventoryAdjustmentLineResponse;
import ch.sghaier.mystocky.dto.stock.InventoryLineResponse;
import ch.sghaier.mystocky.inventory.application.adjustment.InventoryAdjustmentCommand;
import ch.sghaier.mystocky.inventory.application.adjustment.InventoryAdjustmentResult;
import ch.sghaier.mystocky.inventory.application.adjustment.InventoryAdjustmentUseCase;
import ch.sghaier.mystocky.services.stock.InventoryQueryService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/admin/stock/inventory")
@RequiredArgsConstructor
public class AdminInventoryController {

    private final InventoryQueryService inventoryQueryService;
    private final InventoryAdjustmentUseCase inventoryAdjustment;

    @GetMapping("/{locationId}")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<InventoryLineResponse>> getInventory(@PathVariable String locationId) {
        return ResponseEntity.ok(inventoryQueryService.getInventory(locationId));
    }

    @PostMapping("/adjust")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<InventoryAdjustmentResponse> adjust(@RequestBody InventoryAdjustmentRequest request) {
        InventoryAdjustmentResult result = inventoryAdjustment.execute(new InventoryAdjustmentCommand(
                request.getLocationId(), request.getIdempotencyKey(),
                request.getItems() == null ? null : request.getItems().stream()
                        .map(item -> new InventoryAdjustmentCommand.Item(
                                item.getProductId(), item.getCountedQuantity()))
                        .toList()));
        InventoryAdjustmentResponse response = InventoryAdjustmentResponse.builder()
                .adjustmentId(result.adjustmentId())
                .locationId(result.locationCode())
                .lines(result.lines().stream().map(line -> InventoryAdjustmentLineResponse.builder()
                        .productId(line.productId())
                        .expectedQuantity(line.expectedQuantity())
                        .countedQuantity(line.countedQuantity())
                        .difference(line.difference())
                        .adjustmentType(line.adjustmentType())
                        .build()).toList())
                .build();
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
}
