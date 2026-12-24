package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.domain.spec.ProduitFilter;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.stock.StockMovementResponse;
import ch.sghaier.mystocky.dto.produit.*;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.fiscal.FiscalLocalization;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry;
import ch.sghaier.mystocky.fiscal.TaxDefinition;
import ch.sghaier.mystocky.fiscal.TaxProfile;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.dto.rule.EffectiveUnitRules;
import ch.sghaier.mystocky.dto.rule.ProductContext;
import ch.sghaier.mystocky.dto.rule.UnitContextRequest;
import ch.sghaier.mystocky.services.IProduitService;
import ch.sghaier.mystocky.services.IntentLogService;
import ch.sghaier.mystocky.services.rule.ProductContextResolver;
import ch.sghaier.mystocky.pricing.domain.PricingChange;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingUseCase;
import ch.sghaier.mystocky.product.application.ConfigureProductUnitsCommand;
import ch.sghaier.mystocky.product.application.ConfigureProductUnitsUseCase;
import ch.sghaier.mystocky.product.application.GetProductUpdateSnapshotUseCase;
import ch.sghaier.mystocky.product.application.UpdateProductCommand;
import ch.sghaier.mystocky.product.application.UpdateProductUseCase;
import ch.sghaier.mystocky.product.domain.PackagingRelation;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.ProductIdentity;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.product.api.ProductUpdateSnapshot;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.math.BigDecimal;

@RestController
@RequestMapping("/api/produits")
@RequiredArgsConstructor
public class ProduitController {

    private final IProduitService produitService;
    private final CurrentUserProvider currentUserProvider;
    private final IntentLogService intentLogService;
    private final ProductContextResolver productContextResolver;
    private final FiscalLocalizationRegistry fiscalLocalizationRegistry;
    private final UpdateProductUseCase updateProductUseCase;
    private final ConfigureProductUnitsUseCase configureProductUnitsUseCase;
    private final GetProductUpdateSnapshotUseCase getProductUpdateSnapshotUseCase;
    private final ProductPricingResponseProjector productPricingResponseProjector;
    private final MoneyV2ProductPricingUseCase moneyV2ProductPricingUseCase;

    /* ===================== CREATE ===================== */
    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ProduitResponse> createProduit(
            @RequestBody @Valid CreateProduitRequest request
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(productPricingResponseProjector.forCurrentActor(produitService.createProduit(request, userId)));
    }

    /* ===================== READ ===================== */

    @GetMapping("/{id}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<ProduitResponse> getProduit(@PathVariable String id)
    {
        return ResponseEntity.ok(productPricingResponseProjector.forCurrentActor(produitService.getProduit(id)));
    }

    @GetMapping("/sku/{sku}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<ProduitResponse> getProduitBySku(@PathVariable String sku)
    {
        return ResponseEntity.ok(productPricingResponseProjector.forCurrentActor(produitService.getProduitBySku(sku)));
    }

    @GetMapping("/check-sku")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<SkuCheckResponse> checkSku(@RequestParam String sku)
    {
        return ResponseEntity.ok(
                produitService.checkSkuAvailability(sku)
        );
    }

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<ProduitResponse>> listProduits(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int pageSize,
            @RequestParam(defaultValue = "dateCreation") String sortBy,
            @RequestParam(defaultValue = "DESC") String sortOrder,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String categoryId,
            @RequestParam(required = false) String statut) {
        ProduitFilter filter = (search != null || categoryId != null || statut != null)
                ? new ProduitFilter(search, categoryId, statut)
                : null;
        PagedResponse<ProduitResponse> response = produitService.listProduits(page, pageSize, sortBy, sortOrder, filter);
        return ResponseEntity.ok(productPricingResponseProjector.forCurrentActor(
                response, productPricingResponseProjector::forCurrentActor));
    }
    @GetMapping("/{productId}/stock-movements")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<Page<StockMovementResponse>> getStockMovementsByProduct(
            @PathVariable String productId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String source,
            @RequestParam(required = false) String dateFrom,
            @RequestParam(required = false) String dateTo
    ) {
        Pageable pageable = PageRequest.of(
                page,
                size,
                Sort.by("timestamp").descending()
        );

        return ResponseEntity.ok(
                produitService
                        .getMovementsByProduit(productId, pageable, source, dateFrom, dateTo)
                        .map(StockMovementResponse::from)
        );
    }

    @GetMapping("/search")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<ProduitListResponse>> searchProduits(
            @RequestParam String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int pageSize
    ) {
        PagedResponse<ProduitListResponse> response = produitService.searchProduits(q, page, pageSize);
        return ResponseEntity.ok(productPricingResponseProjector.forCurrentActor(
                response, productPricingResponseProjector::forCurrentActor));
    }


    /* ===================== UPDATE ===================== */
    @PutMapping("/{id}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ProduitResponse> updateProduit(
            @PathVariable String id,
            @RequestBody @Valid CreateProduitRequest request
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        ProductUpdateSnapshot persisted = requireProductUpdateSnapshot(id);
        boolean pricingChanged = request.getPricingInfo() != null
                && pricingChanged(request.getPricingInfo(), persisted, id);
        boolean identityChanged = !java.util.Objects.equals(request.getSku(), persisted.sku())
                || !java.util.Objects.equals(request.getNom(), persisted.name())
                || !java.util.Objects.equals(request.getCategorieId(), persisted.categoryId())
                || !java.util.Objects.equals(request.getCodeBarres(), persisted.barcode());
        if (!isAdmin() && (pricingChanged || identityChanged
                || request.getAttributs() != null || request.getStock() != null)) {
            throw new AccessDeniedException("La modification du produit est réservée à ADMIN, hors description seule");
        }
        if (pricingChanged) ensureLegacyPricingWritable(persisted);
        updateProductUseCase.execute(new UpdateProductCommand(
                new ProductId(id),
                new ProductIdentity(request.getSku(), request.getNom(), request.getDescription(),
                        request.getCategorieId(), request.getCodeBarres()),
                request.getAttributs(),
                request.getStock(),
                pricingChanged ? toPricingChange(request.getPricingInfo()) : null,
                userId));
        return ResponseEntity.ok(productPricingResponseProjector.forCurrentActor(produitService.getProduit(id)));
    }


    /* ===================== STOCK ===================== */
    @PatchMapping("/{prod_id}/stock")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ProduitResponse> adjustStock(@PathVariable("prod_id") String prodId,
            @RequestBody @Valid AdjustStockRequest request
    ) {
        long start = System.currentTimeMillis();
        String userId = currentUserProvider.getCurrentUserId();
        String correlationId = UUID.randomUUID().toString();
        ProduitResponse response = produitService.adjustStock(prodId, request, userId, correlationId);
        long durationMs = System.currentTimeMillis() - start;

        intentLogService.recordIntent(
            "MANUAL_ADJUSTMENT",
            correlationId,
            "BACKEND_CONTROLLER",
            userId,
            "",
            "{\"type\":\"" + request.getOperationType() + "\",\"quantity\":" + request.getQuantiteDelta() + ",\"localisation\":\"" + (request.getLocalisation() != null ? request.getLocalisation() : "") + "\"}",
            "{\"productId\":\"" + prodId + "\",\"success\":true}",
            true,
            durationMs
        );

        return ResponseEntity.ok(productPricingResponseProjector.forCurrentActor(response));
    }


    /* ===================== PRICING ===================== */
    @PatchMapping("/{prod_id}/pricing")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ProduitResponse> modifyPricing(@PathVariable("prod_id") String prodId,
            @RequestBody @Valid PricingInfoRequest request
    ) {
        requireAdminForPricingMutation();
        ensureLegacyPricingWritable(requireProductUpdateSnapshot(prodId));
        String userId = currentUserProvider.getCurrentUserId();
        updateProductUseCase.execute(new UpdateProductCommand(new ProductId(prodId), null, null, null,
                toPricingChange(request), userId));
        return ResponseEntity.ok(productPricingResponseProjector.forCurrentActor(produitService.getProduit(prodId)));
    }


    /* ===================== DELETE ===================== */
    @DeleteMapping("/{id}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Void> deleteProduit(
            @PathVariable String id
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        produitService.deleteProduit(id, userId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/unit-hierarchy")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<ProductUnitHierarchyResponse> getUnitHierarchy(@PathVariable String id) {
        return ResponseEntity.ok(productPricingResponseProjector.forCurrentActor(produitService.getUnitHierarchy(id), id));
    }

    @PutMapping("/{id}/unit-hierarchy")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ProductUnitHierarchyResponse> updateUnitHierarchy(
            @PathVariable String id,
            @RequestBody @Valid UpdateProductUnitHierarchyRequest request
    ) {
        requireAdminForUnitPriceMutation(id, request);
        String userId = currentUserProvider.getCurrentUserId();
        List<PackagingRelation> relations = request.getRules() == null ? List.of() : request.getRules().stream()
                .filter(java.util.Objects::nonNull)
                .map(rule -> new PackagingRelation(new Unit(rule.getFromUnit()), new Unit(rule.getToUnit()), rule.getFactor()))
                .toList();
        configureProductUnitsUseCase.execute(new ConfigureProductUnitsCommand(
                new ProductId(id), request.getBaseUnit(), relations,
                request.getSalePrices(), request.getPurchasePrices(), request.isQualifyLegacyPrices(), userId));
        return ResponseEntity.ok(productPricingResponseProjector.forCurrentActor(produitService.getUnitHierarchy(id), id));
    }

    private PricingChange toPricingChange(PricingInfoRequest request) {
        return request == null ? null : new PricingChange(request.getPrixAchat(), request.getPrixVente(),
                request.getDevise(), request.getTvaInclusePrixAchat(), request.getTvaApplicable(), request.getTauxTva());
    }

    private ProductUpdateSnapshot requireProductUpdateSnapshot(String productId) {
        return getProductUpdateSnapshotUseCase.execute(new ProductId(productId))
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Product not found: " + productId));
    }

    private void ensureLegacyPricingWritable(ProductUpdateSnapshot product) {
        if (!Integer.valueOf(1).equals(product.pricingSchemaVersion())) {
            throw new org.springframework.web.server.ResponseStatusException(HttpStatus.CONFLICT,
                    "Legacy pricing writes are disabled for Money v2 products; use /pricing-v2");
        }
    }

    private boolean pricingChanged(PricingInfoRequest request, ProductUpdateSnapshot product, String productId) {
        BigDecimal purchasePrice = product.purchasePrice();
        BigDecimal salePrice = product.salePrice();
        boolean moneyV2 = Integer.valueOf(2).equals(product.pricingSchemaVersion());
        if (moneyV2) {
            var canonical = moneyV2ProductPricingUseCase.read(new ProductId(productId)).pricing();
            purchasePrice = canonical.purchasePrice().map(ch.sghaier.mystocky.pricing.domain.Money::amount).orElse(null);
            salePrice = canonical.baseSalePrice().map(ch.sghaier.mystocky.pricing.domain.Money::amount).orElse(null);
        }
        // A V2 product may still carry a legacy historical price. Treat either representation
        // as unchanged on this legacy-shaped update request; actual V2 price writes use /pricing-v2.
        boolean purchaseChanged = moneyV2
                ? amountChanged(request.getPrixAchat(), purchasePrice)
                    && amountChanged(request.getPrixAchat(), product.purchasePrice())
                : amountChanged(request.getPrixAchat(), purchasePrice);
        boolean saleChanged = moneyV2
                ? amountChanged(request.getPrixVente(), salePrice)
                    && amountChanged(request.getPrixVente(), product.salePrice())
                : amountChanged(request.getPrixVente(), salePrice);
        boolean legacyTaxFlagsChanged = !moneyV2
                && (request.getTvaInclusePrixAchat() != null || request.getTvaApplicable() != null);
        return purchaseChanged
                || saleChanged
                || (request.getDevise() != null && !request.getDevise().trim().equalsIgnoreCase(product.currency()))
                || (request.getTauxTva() != null && decimalChanged(request.getTauxTva(), product.taxRate()))
                || legacyTaxFlagsChanged;
    }

    private boolean amountChanged(java.math.BigDecimal requested, java.math.BigDecimal persisted) {
        return requested != null && decimalChanged(requested, persisted);
    }

    private boolean decimalChanged(java.math.BigDecimal left, java.math.BigDecimal right) {
        return left == null || right == null || left.compareTo(right) != 0;
    }

    private boolean isAdmin() {
        return SecurityContextHolder.getContext().getAuthentication() != null
                && SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority())
                        || "ADMIN".equals(authority.getAuthority()));
    }

    private void requireAdminForUnitPriceMutation(String productId, UpdateProductUnitHierarchyRequest request) {
        if (request.isQualifyLegacyPrices()) {
            requireAdminForPricingMutation();
            return;
        }

        ProductUnitHierarchyResponse current = produitService.getUnitHierarchy(productId);
        String baseUnit = current.getBaseUnit();
        if (containsUnit(request.getSalePrices(), baseUnit)
                || containsUnit(request.getPurchasePrices(), baseUnit)
                || unitPricesDiffer(current.getSalePrices(), request.getSalePrices(), baseUnit)
                || unitPricesDiffer(current.getPurchasePrices(), request.getPurchasePrices(), baseUnit)) {
            requireAdminForPricingMutation();
        }
    }

    private boolean containsUnit(Map<String, BigDecimal> requested, String unit) {
        if (requested == null || unit == null) return false;
        String normalized = ch.sghaier.mystocky.utilities.UnitNormalizer.normalize(unit);
        return requested.keySet().stream().filter(java.util.Objects::nonNull)
                .map(ch.sghaier.mystocky.utilities.UnitNormalizer::normalize)
                .anyMatch(normalized::equals);
    }

    private boolean unitPricesDiffer(Map<String, BigDecimal> current, Map<String, BigDecimal> requested,
                                     String baseUnit) {
        String normalizedBase = baseUnit == null ? "" : ch.sghaier.mystocky.utilities.UnitNormalizer.normalize(baseUnit);
        Map<String, BigDecimal> persisted = normalizedPrices(current, normalizedBase);
        Map<String, BigDecimal> incoming = normalizedPrices(requested, normalizedBase);
        if (!persisted.keySet().equals(incoming.keySet())) return true;
        return persisted.entrySet().stream().anyMatch(entry -> incoming.get(entry.getKey()) == null
                || entry.getValue().compareTo(incoming.get(entry.getKey())) != 0);
    }

    private Map<String, BigDecimal> normalizedPrices(Map<String, BigDecimal> prices, String baseUnit) {
        Map<String, BigDecimal> normalized = new java.util.LinkedHashMap<>();
        if (prices == null) return normalized;
        prices.forEach((unit, amount) -> {
            if (unit == null || amount == null) return;
            String code = ch.sghaier.mystocky.utilities.UnitNormalizer.normalize(unit);
            if (!code.equals(baseUnit)) normalized.put(code, amount);
        });
        return normalized;
    }

    private void requireAdminForPricingMutation() {
        if (!isAdmin()) throw new AccessDeniedException("La modification des prix est réservée à ADMIN");
    }

    @GetMapping("/{id}/stock-availability")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<StockAvailabilityResponse> getStockAvailability(
            @PathVariable String id,
            @RequestParam(required = false) String localisation
    ) {
        return ResponseEntity.ok(produitService.getStockAvailability(id, localisation));
    }

    @GetMapping("/stock-movements/recent")
    @Intent(IntentType.PROJECTION)
    public Page<StockMovementResponse> recent(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String source,
            @RequestParam(required = false) String dateFrom,
            @RequestParam(required = false) String dateTo,
            @RequestParam(required = false) String productId
    ) {
        return produitService
                .getRecentStockMovements(PageRequest.of(page, size, Sort.by("timestamp").descending()), source, dateFrom, dateTo, productId)
                .map(StockMovementResponse::from);
    }

    @GetMapping("/{productId}/invoice-context")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<InvoiceProductContextResponse> getInvoiceContext(@PathVariable String productId) {
        ProduitResponse product = produitService.getProduit(productId);

        List<LocationStockInfo> locations = new java.util.ArrayList<>();
        String defaultLocation = null;

        if (product.getStock() != null) {
            for (StockInfoResponse stockInfo : product.getStock().values()) {
                if (stockInfo.getLocalisation() != null && defaultLocation == null) {
                    defaultLocation = stockInfo.getLocalisation();
                }
                if (stockInfo.getQuantitesParLocalisation() != null) {
                    for (java.util.Map.Entry<String, java.math.BigDecimal> entry : stockInfo.getQuantitesParLocalisation().entrySet()) {
                        locations.add(new LocationStockInfo(
                            entry.getKey(),
                            entry.getKey(),
                            stockInfo.getUnite(),
                            entry.getValue()
                        ));
                    }
                }
            }
        }

        List<LocationStockInfo> uniqueLocations = locations.stream()
            .collect(java.util.stream.Collectors.collectingAndThen(
                java.util.stream.Collectors.toMap(
                    LocationStockInfo::code,
                    loc -> loc,
                    (a, b) -> a
                ),
                map -> new java.util.ArrayList<>(map.values())
            ));

        InvoiceProductContextResponse response = InvoiceProductContextResponse.builder()
            .id(product.getId())
            .sku(product.getSku())
            .nom(product.getNom())
            .description(product.getDescription())
            .codeBarres(product.getCodeBarres())
            .categorie(product.getCategorie())
            .categorieId(product.getCategorieId())
            .pricing(product.getPricing())
            .stock(product.getStock())
            .stockTotal(product.getStockTotal())
            .unitHierarchy(product.getUnitHierarchy())
            .images(product.getImages())
            .statut(product.getStatut())
            .actif(product.getActif())
            .conditioningSummary(product.getConditioningSummary())
            .saleReferences(product.getSaleReferences())
            .purchaseReferences(product.getPurchaseReferences())
            .availableLocations(uniqueLocations)
            .defaultLocation(defaultLocation)
            .taxCode(product.getTaxCode())
            .taxName(product.getTaxName())
            .build();

        return ResponseEntity.ok(productPricingResponseProjector.forCurrentActor(response));
    }

    @PostMapping("/{productId}/context")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ProductContext> getProductContext(
            @PathVariable String productId,
            @RequestBody(required = false) UnitContextRequest request
    ) {
        String clientId = request != null ? request.getClientId() : null;
        String channel = request != null ? request.getChannel() : null;
        java.util.Map<String, Integer> stockByUnit = request != null ? request.getStockByUnit() : null;

        ProductContext context = productContextResolver.resolveFull(productId, clientId, channel, stockByUnit);
        return ResponseEntity.ok(context);
    }

    @PostMapping("/{productId}/unit-context")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<EffectiveUnitRules> getUnitContext(
            @PathVariable String productId,
            @RequestBody(required = false) UnitContextRequest request
    ) {
        String clientId = request != null ? request.getClientId() : null;
        String channel = request != null ? request.getChannel() : null;
        java.util.Map<String, Integer> stockByUnit = request != null ? request.getStockByUnit() : null;

        EffectiveUnitRules rules = productContextResolver.resolve(productId, clientId, channel, stockByUnit);
        return ResponseEntity.ok(rules);
    }

    @GetMapping("/tax-definitions")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<List<TaxDefinitionResponse>> getTaxDefinitions(
            @RequestParam(required = false) String fiscalCountry
    ) {
        String countryCode = (fiscalCountry != null && !fiscalCountry.isBlank())
                ? fiscalCountry.trim().toUpperCase() : "TN";
        FiscalLocalization localization = fiscalLocalizationRegistry.resolve(countryCode);
        TaxProfile activeProfile = localization.getActiveTaxProfile(java.time.LocalDate.now())
                .orElseGet(() -> localization.getLatestTaxProfile().orElse(null));
        List<TaxDefinitionResponse> taxes = activeProfile != null
                ? activeProfile.taxes().stream()
                        .filter(TaxDefinition::active)
                        .map(td -> new TaxDefinitionResponse(td.code(), td.name(), td.rate()))
                        .toList()
                : List.of();
        return ResponseEntity.ok(taxes);
    }

}
