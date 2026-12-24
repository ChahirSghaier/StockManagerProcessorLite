package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.produit.DefaultLocationResponse;
import ch.sghaier.mystocky.dto.produit.LocationTreeResponse;
import ch.sghaier.mystocky.dto.produit.StockLocationActiveResponse;
import ch.sghaier.mystocky.dto.produit.StockLocationProductQuantityResponse;
import ch.sghaier.mystocky.dto.stock.StockMovementResponse;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.services.produit.DefaultLocationResolver;
import ch.sghaier.mystocky.services.produit.LocationTreeService;
import ch.sghaier.mystocky.services.produit.StockLocationAdminService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;

/**
 * Contrôleur lecture seule pour les agents.
 * Expose les mêmes données que l'admin pour les emplacements,
 * sans les actions d'écriture (create, archive).
 */
@RestController
@RequestMapping("/api/agent/stock/locations")
@RequiredArgsConstructor
public class AgentStockLocationController {

    private final StockLocationAdminService stockLocationAdminService;
    private final LocationTreeService locationTreeService;
    private final DefaultLocationResolver defaultLocationResolver;
    private final ProductPricingResponseProjector productPricingResponseProjector;

    @GetMapping("/tree")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<LocationTreeResponse>> getTree() {
        return ResponseEntity.ok(locationTreeService.getTree(null));
    }

    /** Emplacement par défaut (lecture seule, miroir de l'admin) */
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

    /** Liste les emplacements actifs (lecture seule) */
    @GetMapping("/active")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<StockLocationActiveResponse>> listActiveLocations() {
        return ResponseEntity.ok(stockLocationAdminService.listActiveLocations());
    }

    /** Produits d'un emplacement (lecture seule) */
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
        Page<StockLocationProductQuantityResponse> products = stockLocationAdminService.listLocationProductQuantities(
                locationCode, page, size, sku, categorie, minQuantity, sortBy, effectiveSortDirection
        );
        return ResponseEntity.ok(products.map(productPricingResponseProjector::forCurrentActor));
    }

    /** Mouvements d'un emplacement (lecture seule) */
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
