package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.dto.produit.DefaultLocationResponse;
import ch.sghaier.mystocky.dto.produit.LocationPolicyResponse;
import ch.sghaier.mystocky.dto.produit.LocationTreeResponse;
import ch.sghaier.mystocky.dto.produit.StockLocationActiveResponse;
import ch.sghaier.mystocky.dto.produit.StockLocationCreateRequest;
import ch.sghaier.mystocky.dto.produit.StockLocationProductQuantityResponse;
import ch.sghaier.mystocky.dto.produit.StockLocationUpdateRequest;
import ch.sghaier.mystocky.dto.stock.StockMovementResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.produit.DefaultLocationResolver;
import ch.sghaier.mystocky.services.produit.LocationTreeService;
import ch.sghaier.mystocky.services.produit.StockLocationAdminService;
import ch.sghaier.mystocky.services.stock.LocationHierarchyPolicy;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.DeleteMapping;

import java.math.BigDecimal;
import java.util.List;

@RestController
@RequestMapping("/api/admin/stock/locations")
@RequiredArgsConstructor
@Slf4j
public class AdminStockLocationController {

    private final StockLocationAdminService stockLocationAdminService;
    private final LocationTreeService locationTreeService;
    private final CurrentUserProvider currentUserProvider;
    private final DefaultLocationResolver defaultLocationResolver;
    private final LocationHierarchyPolicy hierarchyPolicy;

    @GetMapping("/policy")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<LocationPolicyResponse> getPolicy() {
        return ResponseEntity.ok(hierarchyPolicy.describePolicy());
    }

    @GetMapping("/tree")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<LocationTreeResponse>> getTree() {
        return ResponseEntity.ok(locationTreeService.getTree(null));
    }

    @GetMapping("/default")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<DefaultLocationResponse> getDefaultLocation() {
        String code = defaultLocationResolver.getDefaultLocationCode();
        StockLocationJpa loc = stockLocationAdminService.findByCode(code);
        if (loc != null) {
            return ResponseEntity.ok(DefaultLocationResponse.builder()
                .code(loc.getCode())
                .label(loc.getLabel() != null ? loc.getLabel() : loc.getCode())
                .type(loc.getType() != null ? loc.getType().name() : "STORE")
                .displayOrder(loc.getDisplayOrder() != null ? loc.getDisplayOrder() : 0)
                .build());
        }
        return ResponseEntity.ok(DefaultLocationResponse.builder()
            .code(code)
            .label(code)
            .type("STORE")
            .displayOrder(0)
            .build());
    }

    @PatchMapping("/{locationCode}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<StockLocationActiveResponse> updateLocation(
            @PathVariable String locationCode,
            @RequestBody StockLocationUpdateRequest request
    ) {
        StockLocationActiveResponse updated = stockLocationAdminService.updateLocationWithResponse(
                locationCode,
                request.getLabel(), request.getDescription(), request.getActive(), request.getDisplayOrder(), request.getParentCode());
        return ResponseEntity.ok(updated);
    }

    @GetMapping("/active")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<StockLocationActiveResponse>> listActiveLocations() {
        return ResponseEntity.ok(stockLocationAdminService.listActiveLocations());
    }

    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<StockLocationActiveResponse> createLocation(@RequestBody StockLocationCreateRequest request) {
        String userId = currentUserProvider.getCurrentUserId();
        StockLocationActiveResponse response;

        if (request == null) {
            return ResponseEntity.badRequest().build();
        }

        if (request.getKind() != null && request.getParentCode() != null) {
            // New format: CreateLocationCommand {label, kind, parentCode}
            response = stockLocationAdminService.createLocationFromCommand(
                    request.getLabel(), request.getKind(), request.getParentCode(), userId);
        } else if (request.getCode() != null) {
            log.warn("LEGACY_LOCATION_CREATE_USED — code={}, type={}, warehouseId={}, parentId={}",
                    request.getCode(), request.getType(), request.getWarehouseId(), request.getParentId());
            response = stockLocationAdminService.createLocation(request, userId);
        } else if (request.getType() != null) {
            log.warn("LEGACY_LOCATION_CREATE_USED (configured) — type={}", request.getType());
            response = stockLocationAdminService.createConfiguredLocation(
                    request.getType(), userId);
        } else {
            return ResponseEntity.badRequest().build();
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @DeleteMapping("/{locationCode}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Void> archiveLocation(@PathVariable String locationCode) {
        String userId = currentUserProvider.getCurrentUserId();
        stockLocationAdminService.archiveConfiguredLocation(locationCode, userId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{locationCode}/products")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<Page<StockLocationProductQuantityResponse>> listLocationProducts(
            @PathVariable String locationCode,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String sku,
            @RequestParam(required = false) String categorie,
            @RequestParam(required = false) BigDecimal minQuantity,
            @RequestParam(required = false) String sortBy,
            @RequestParam(required = false) String sortOrder,
            @RequestParam(name = "sortDirection", required = false) String legacySortDirection
    ) {
        String effectiveSortDirection = sortOrder != null ? sortOrder : legacySortDirection;
        return ResponseEntity.ok(
                stockLocationAdminService.listLocationProductQuantities(
                        locationCode,
                        page,
                        size,
                        sku,
                        categorie,
                        minQuantity,
                        sortBy,
                        effectiveSortDirection
                )
        );
    }

    @GetMapping("/{locationCode}/movements")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<Page<StockMovementResponse>> listLocationMovements(
            @PathVariable String locationCode,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String source,
            @RequestParam(required = false) String dateFrom,
            @RequestParam(required = false) String dateTo
    ) {
        return ResponseEntity.ok(
                stockLocationAdminService
                        .listLocationMovements(locationCode, page, size, source, dateFrom, dateTo)
                        .map(StockMovementResponse::from)
        );
    }
}
