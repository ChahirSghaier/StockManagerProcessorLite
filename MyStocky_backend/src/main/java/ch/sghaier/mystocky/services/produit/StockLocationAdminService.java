package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.StockLocationActiveResponse;
import ch.sghaier.mystocky.dto.produit.StockLocationCreateRequest;
import ch.sghaier.mystocky.dto.produit.StockLocationProductQuantityResponse;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.services.UiConfigService;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.domain.location.LocationUsagePolicy;
import ch.sghaier.mystocky.exception.DomainException;
import ch.sghaier.mystocky.services.stock.LocationCodePolicy;
import ch.sghaier.mystocky.services.stock.LocationHierarchyPolicy;
import ch.sghaier.mystocky.utilities.LocationDisplayHelper;
import ch.sghaier.mystocky.events.LocationArchivedEvent;
import ch.sghaier.mystocky.events.LocationCreatedEvent;
import ch.sghaier.mystocky.events.LocationUpdatedEvent;
import org.springframework.context.ApplicationEventPublisher;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class StockLocationAdminService {

    private static final int DEFAULT_PAGE_SIZE = 20;
    private static final int MAX_PAGE_SIZE = 200;

    private static final String UNIT_PIECE = "piece";
    private static final String UNIT_CARTON = "carton";
    private static final String UNIT_PALETTE = "palette";
    private static final String UNIT_KG = "kg";
    private static final String UNIT_G = "g";
    private static final String UNIT_MG = "mg";
    private static final String UNIT_L = "l";
    private static final String UNIT_ML = "ml";
    private static final String UNIT_M = "m";
    private static final String UNIT_MM = "mm";

    private final JpaStockLocationRepository stockLocationRepository;
    private final JpaProductRepository jpaProductRepository;
    private final JpaStockMovementRepository stockMovementRepository;
    private final StockQueryService stockQueryService;
    private final StockUnitConverter stockUnitConverter;
    private final CommercialUnitSemanticsService commercialUnitSemanticsService;
    private final UiConfigService uiConfigService;
    private final ProductJsonParser productJsonParser;
    private final LocationFactory locationFactory;
    private final ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository stockBalanceRepository;
    private final LocationHierarchyPolicy locationHierarchyPolicy;
    private final ApplicationEventPublisher eventPublisher;

    public List<StockLocationActiveResponse> listActiveLocations() {
        Map<String, LocationStats> statsByCode = buildLocationStatsByCode();
        List<StockLocationJpa> activeLocations = stockLocationRepository.findAllActiveOrdered();

        return activeLocations.stream()
                .map(loc -> buildLocationSummary(loc.getCode(), statsByCode.get(loc.getCode()), true, loc))
                .toList();
    }

    public StockLocationActiveResponse createConfiguredLocation(String rawType, String userId) {
        String locationCode = uiConfigService.createStockLocation(rawType, userId);
        StockLocationJpa jpa = stockLocationRepository.findByCode(locationCode).orElse(null);
        LocationType type = parseLocationType(rawType);
        if (jpa == null && type != LocationType.CUSTOM) {
            jpa = locationFactory.createSystemRoot(type, locationCode);
            stockLocationRepository.save(jpa);
            log.info("Materialized configured location {} (type={})", locationCode, type);
            if (eventPublisher != null) {
                eventPublisher.publishEvent(new LocationCreatedEvent(locationCode, type.name()));
            }
        }
        Map<String, LocationStats> statsByCode = buildLocationStatsByCode();
        return buildLocationSummary(locationCode, statsByCode.get(locationCode), true, jpa);
    }

    @Transactional
    public StockLocationActiveResponse createLocationFromCommand(String label, String kind, String parentCode, String userId) {
        LocationKind locationKind = LocationKind.valueOf(kind);
        StockLocationJpa parent = stockLocationRepository.findByCode(parentCode)
                .orElseThrow(() -> new IllegalArgumentException("Parent non trouvé: " + parentCode));
        StockLocationJpa location = locationFactory.createChild(parent, label, locationKind);
        if (stockLocationRepository.existsByCode(location.getCode())) {
            throw new IllegalArgumentException("Location code already exists: " + location.getCode());
        }
        stockLocationRepository.save(location);
        log.info("Created location from command: {} (kind={}) under {}", location.getCode(), kind, parentCode);
        if (eventPublisher != null) {
            eventPublisher.publishEvent(new LocationCreatedEvent(location.getCode(), location.getType() != null ? location.getType().name() : "CUSTOM"));
        }
        Map<String, LocationStats> statsByCode = buildLocationStatsByCode();
        return buildLocationSummary(location.getCode(), statsByCode.get(location.getCode()), true, location);
    }

    @Transactional
    public StockLocationActiveResponse createLocation(StockLocationCreateRequest request, String userId) {
        if (stockLocationRepository.existsByCode(request.getCode())) {
            throw new IllegalArgumentException("Location code already exists: " + request.getCode());
        }

        StockLocationJpa location;
        if (request.getParentId() != null) {
            StockLocationJpa parent = stockLocationRepository.findById(request.getParentId())
                    .orElseThrow(() -> new IllegalArgumentException("Parent location not found: " + request.getParentId()));
            if (parent.getId().equals(request.getParentId())) {
                throw new IllegalArgumentException("Location cannot be its own parent");
            }
            String label = request.getLabel() != null ? request.getLabel() : request.getCode();
            location = locationFactory.createChild(parent, label, LocationKind.STORAGE_AREA);
        } else {
            location = locationFactory.createSystemRoot(parseLocationType(request.getType()), request.getCode());
        }

        stockLocationRepository.save(location);
        log.info("Created location: {} ({}) [via legacy bridge]", location.getCode(), location.getId());

        Map<String, LocationStats> statsByCode = buildLocationStatsByCode();
        return buildLocationSummary(location.getCode(), statsByCode.get(location.getCode()), false, location);
    }

    public StockLocationJpa findByCode(String locationCode) {
        return stockLocationRepository.findByCode(locationCode).orElse(null);
    }

    public void updateLocation(String locationCode, String label, Boolean active, Integer displayOrder) {
        updateLocation(locationCode, label, null, active, displayOrder, null);
    }

    public void updateLocation(String locationCode, String label, Boolean active, Integer displayOrder, String parentCode) {
        updateLocation(locationCode, label, null, active, displayOrder, parentCode);
    }

    @Transactional
    public void updateLocation(String locationCode, String label, String description, Boolean active, Integer displayOrder, String parentCode) {
        StockLocationJpa entity = stockLocationRepository.findByCode(locationCode)
                .orElseThrow(() -> new IllegalArgumentException("Location not found: " + locationCode));
        Boolean oldActive = entity.getActive();
        if (Boolean.FALSE.equals(active) && Boolean.TRUE.equals(oldActive)) {
            assertCanDeactivate(entity);
        }
        if (parentCode != null) {
            if (parentCode.isBlank()) {
                locationHierarchyPolicy.validateParentChange(entity, null, entity.getParent());
                entity.setParent(null);
            } else {
                if (parentCode.equals(locationCode)) {
                    throw new IllegalArgumentException("Location cannot be its own parent");
                }
                StockLocationJpa parent = stockLocationRepository.findByCode(parentCode)
                        .orElseThrow(() -> new IllegalArgumentException("Parent location not found: " + parentCode));
                locationHierarchyPolicy.validateParentChange(entity, parent, entity.getParent());
                validateSubtreeDepth(entity, LocationFactory.computeLevel(parent) + 1, new HashSet<>());
                entity.setParent(parent);
            }
        }

        if (Boolean.TRUE.equals(active) && !Boolean.TRUE.equals(oldActive)) {
            LocationUsagePolicy.validateActivation(entity);
        }
        if (label != null) {
            entity.setLabel(label);
        }
        if (description != null) {
            entity.setDescription(description);
        }
        if (active != null) {
            entity.setActive(active);
        }
        if (displayOrder != null) {
            entity.setDisplayOrder(displayOrder);
        }
        entity.setUpdatedAt(LocalDateTime.now());
        stockLocationRepository.save(entity);
        if (eventPublisher != null) {
            boolean activeChanged = active != null && !active.equals(oldActive);
            eventPublisher.publishEvent(new LocationUpdatedEvent(locationCode, activeChanged));
        }
    }

    private void validateSubtreeDepth(StockLocationJpa location, int level, Set<String> visited) {
        String identity = location.getId() != null ? "id:" + location.getId() : "code:" + location.getCode();
        if (!visited.add(identity)) {
            throw new DomainException("Un cycle empêche de valider la profondeur de " + location.getCode());
        }
        if (level > LocationFactory.MAX_DEPTH) {
            throw new DomainException("Profondeur maximale atteinte (" + LocationFactory.MAX_DEPTH
                    + " niveaux) lors du déplacement de " + location.getCode());
        }

        List<StockLocationJpa> children = stockLocationRepository.findByParent_Code(location.getCode());
        if (children == null) {
            return;
        }
        for (StockLocationJpa child : children) {
            validateSubtreeDepth(child, level + 1, visited);
        }
    }

    @Transactional
    public StockLocationActiveResponse updateLocationWithResponse(String locationCode, String label, Boolean active, Integer displayOrder, String parentCode) {
        return updateLocationWithResponse(locationCode, label, null, active, displayOrder, parentCode);
    }

    @Transactional
    public StockLocationActiveResponse updateLocationWithResponse(String locationCode, String label, String description, Boolean active, Integer displayOrder, String parentCode) {
        updateLocation(locationCode, label, description, active, displayOrder, parentCode);
        StockLocationJpa entity = stockLocationRepository.findByCode(locationCode)
                .orElseThrow(() -> new IllegalArgumentException("Location not found: " + locationCode));
        Map<String, LocationStats> statsByCode = buildLocationStatsByCode();
        return buildLocationSummary(locationCode, statsByCode.get(locationCode), true, entity);
    }

    @Transactional
    public void archiveConfiguredLocation(String rawLocationCode, String userId) {
        String locationCode = rawLocationCode != null ? rawLocationCode.trim().toUpperCase() : null;
        if (locationCode == null || locationCode.isBlank()) {
            throw new IllegalArgumentException("Code emplacement invalide");
        }

        StockLocationJpa entity = stockLocationRepository.findByCode(locationCode)
                .orElseThrow(() -> new IllegalArgumentException("Emplacement introuvable: " + locationCode));

        assertCanDeactivate(entity);

        entity.setActive(false);
        entity.setUpdatedAt(LocalDateTime.now());
        stockLocationRepository.save(entity);

        try {
            uiConfigService.archiveStockLocation(locationCode, userId);
        } catch (Exception ignored) {
        }

        if (eventPublisher != null) {
            eventPublisher.publishEvent(new LocationArchivedEvent(locationCode));
        }
        log.info("Location {} successfully archived (active=false) by user {}", locationCode, userId);
    }

    private void assertCanDeactivate(StockLocationJpa entity) {
        String locationCode = entity.getCode();
        if (LocationCodePolicy.MAGASIN.equals(locationCode)) {
            throw new IllegalStateException(LocationCodePolicy.MAGASIN
                    + " est reserve comme emplacement racine de base et ne peut pas etre archive");
        }
        if (!Boolean.TRUE.equals(entity.getActive())) {
            throw new IllegalStateException("L'emplacement est déjà archivé");
        }

        // S16: Deactivation must preserve a usable parent for every active child.
        long activeChildrenCount = stockLocationRepository.findByParent_Code(locationCode).stream()
                .filter(child -> Boolean.TRUE.equals(child.getActive()))
                .count();
        if (activeChildrenCount > 0) {
            throw new IllegalStateException(
                    "Impossible d'archiver « " + locationCode + "» : il contient encore "
                    + activeChildrenCount + " emplacement(s) actif(s). Archivez-les d'abord.");
        }

        LocationStats stats = buildLocationStatsByCode().get(locationCode);
        boolean hasAnyMovement = stockMovementRepository
                .countByFromLocationCodeOrToLocationCode(locationCode) > 0;
        if (isActive(stats) || hasAnyMovement) {
            throw new IllegalStateException("Impossible d'archiver un emplacement avec stock ou mouvements");
        }
    }

    private boolean isActive(LocationStats stats) {
        return stats != null && (stats.productCount > 0 || !stats.quantityByBaseUnit.isEmpty());
    }

    @Transactional(readOnly = true)
    public Page<StockLocationProductQuantityResponse> listLocationProductQuantities(
            String rawLocationCode,
            int page,
            int size,
            String sku,
            String categorie,
            BigDecimal minQuantity,
            String sortBy,
            String sortDirection
    ) {
        String locationCode = rawLocationCode != null ? rawLocationCode.trim().toUpperCase() : null;
        Pageable pageable = safePageable(page, size);

        if (locationCode == null) {
            return Page.empty(pageable);
        }

        ch.sghaier.mystocky.dto.produit.LocationProductsFilter filter = new ch.sghaier.mystocky.dto.produit.LocationProductsFilter();
        filter.setSku(sku);
        filter.setCategorie(categorie);
        filter.setMinQuantity(minQuantity);

        org.springframework.data.jpa.domain.Specification<ch.sghaier.mystocky.domain.entity.StockBalanceJpa> spec = 
                ch.sghaier.mystocky.domain.jparepo.StockBalanceSpecs.byFilter(locationCode, filter);
        
        org.springframework.data.domain.Sort sort = resolveJpaSort(sortBy, sortDirection);
        Pageable sortedPageable = org.springframework.data.domain.PageRequest.of(page, size, sort);

        Page<ch.sghaier.mystocky.domain.entity.StockBalanceJpa> balancesPage = stockBalanceRepository.findAll(spec, sortedPageable);

        return balancesPage.map(this::mapToProductQuantityResponse);
    }
    
    private org.springframework.data.domain.Sort resolveJpaSort(String sortBy, String sortDirection) {
        if (sortBy == null || sortBy.isBlank()) {
            return org.springframework.data.domain.Sort.unsorted();
        }
        org.springframework.data.domain.Sort.Direction direction = 
            "desc".equalsIgnoreCase(sortDirection) ? org.springframework.data.domain.Sort.Direction.DESC : org.springframework.data.domain.Sort.Direction.ASC;
        
        return switch (sortBy.toLowerCase()) {
            case "sku" -> org.springframework.data.domain.Sort.by(direction, "product.sku");
            case "categorie" -> org.springframework.data.domain.Sort.by(direction, "product.categorie.code");
            case "quantite" -> org.springframework.data.domain.Sort.by(direction, "currentQuantity");
            default -> org.springframework.data.domain.Sort.unsorted();
        };
    }
    
    private StockLocationProductQuantityResponse mapToProductQuantityResponse(ch.sghaier.mystocky.domain.entity.StockBalanceJpa balance) {
        ProductJpa product = balance.getProduct();
        String locationCode = balance.getLocation().getCode();
        
        StockUnitConverter.UnitViewSnapshot unitSnapshot = stockUnitConverter.snapshotForProduct(ProductStockView.fromProductJpa(product));
        BigDecimal quantity = safe(BigDecimal.valueOf(balance.getCurrentQuantity()));
        String unite = product.getBaseUnit();
        if (unite == null || unite.isBlank()) {
            unite = unitSnapshot.baseUnit();
        }
        
        BigDecimal quantityInBase = toBaseQuantity(quantity, unite, unitSnapshot);
        String baseUnit = unitSnapshot.baseUnit() != null ? UnitNormalizer.normalize(unitSnapshot.baseUnit()) : "";
        if (baseUnit.isBlank()) {
            baseUnit = unite != null ? UnitNormalizer.normalize(unite) : "";
        }
        
        return StockLocationProductQuantityResponse.builder()
                .locationCode(locationCode)
                .locationLabel(LocationDisplayHelper.toDisplayLabel(locationCode))
                .productId(String.valueOf(product.getId()))
                .sku(safeString(product.getSku()))
                .codeBarres(safeString(product.getCodeBarres()))
                .productName(safeString(product.getNom()))
                .categorieId(safeString(product.getCategorieId()))
                .unite(safeString(unite))
                .quantity(scaleQuantity(quantity))
                .baseUnit(baseUnit)
                .quantityInBaseUnit(scaleQuantity(quantityInBase))
                .quantityDisplay(commercialUnitSemanticsService.buildQuantityDisplay(product, quantityInBase, baseUnit))
                .purchaseReferences(commercialUnitSemanticsService.buildReferencePrices(
                        product,
                        CommercialUnitSemanticsService.PricingMode.ACHAT
                ))
                .saleReferences(commercialUnitSemanticsService.buildReferencePrices(
                        product,
                        CommercialUnitSemanticsService.PricingMode.VENTE
                ))
                .conditioningSummary(commercialUnitSemanticsService.buildConditioningSummary(product))
                .lastUpdate(balance.getLastMovementTimestamp())
                .build();
    }

    public Page<StockMovementCommand> listLocationMovements(String rawLocationCode, int page, int size) {
        return listLocationMovements(rawLocationCode, page, size, null, null, null);
    }

    public Page<StockMovementCommand> listLocationMovements(
            String rawLocationCode,
            int page,
            int size,
            String source,
            String dateFrom,
            String dateTo
    ) {
        String locationCode = rawLocationCode != null ? rawLocationCode.trim().toUpperCase() : null;
        Pageable pageable = safeMovementPageable(page, size);

        if (locationCode == null || locationCode.isBlank()) {
            return Page.empty(pageable);
        }

        return stockQueryService.getMovementsByLocation(locationCode, pageable, source, dateFrom, dateTo);
    }



    private void aggregateProductStockLocations(Map<String, LocationStats> statsByCode) {
        List<Object[]> rows = stockBalanceRepository.aggregateStockByLocationAndProduct();
        if (rows == null || rows.isEmpty()) {
            return;
        }

        Map<String, List<Object[]>> byProduct = rows.stream()
                .collect(Collectors.groupingBy(row -> String.valueOf(row[1])));

        Map<String, ProductJpa> productsById = jpaProductRepository.findAllById(new ArrayList<>(byProduct.keySet())).stream()
                .collect(Collectors.toMap(ProductJpa::getId, product -> product, (existing, ignored) -> existing));

        for (Map.Entry<String, List<Object[]>> entry : byProduct.entrySet()) {
            List<Object[]> productRows = entry.getValue();
            for (Object[] row : productRows) {
                String code = row[0] != null ? String.valueOf(row[0]) : null;
                BigDecimal quantity = safe(toBigDecimal(row[2]));
                if (code != null && !code.isBlank() && quantity.compareTo(BigDecimal.ZERO) > 0) {
                    statsByCode.computeIfAbsent(code, ignored -> new LocationStats()).productCount += 1;
                }
            }

            try {
                ProductJpa product = productsById.get(entry.getKey());
                if (product == null) {
                    continue;
                }

                StockUnitConverter.UnitViewSnapshot unitSnapshot = stockUnitConverter.snapshotForProduct(ProductStockView.fromProductJpa(product));

                String sourceUnit = product.getBaseUnit();
                if (sourceUnit == null || sourceUnit.isBlank()) {
                    sourceUnit = unitSnapshot.baseUnit();
                }

                String baseUnit = unitSnapshot.baseUnit() != null ? UnitNormalizer.normalize(unitSnapshot.baseUnit()) : "";
                if (baseUnit.isBlank()) {
                    baseUnit = sourceUnit != null ? UnitNormalizer.normalize(sourceUnit) : "";
                }
                if (baseUnit.isBlank()) {
                    baseUnit = UNIT_PIECE;
                }

                for (Object[] row : productRows) {
                    String code = row[0] != null ? String.valueOf(row[0]) : null;
                    BigDecimal quantity = safe(toBigDecimal(row[2]));
                    if (code == null || quantity.compareTo(BigDecimal.ZERO) <= 0) {
                        continue;
                    }

                    BigDecimal quantityInBase = toBaseQuantity(quantity, sourceUnit, unitSnapshot);
                    LocationStats stats = statsByCode.computeIfAbsent(code, ignored -> new LocationStats());
                    stats.quantityByBaseUnit.merge(baseUnit, quantityInBase, BigDecimal::add);
                }
            } catch (RuntimeException ex) {
                log.warn("Produit ignore dans aggregation emplacements productId={} message={}",
                        entry.getKey(), ex.getMessage());
            }
        }
    }

    private void aggregateMovementLocations(Map<String, LocationStats> statsByCode) {
        for (Object[] row : stockMovementRepository.countGroupedByFromLocationCode()) {
            incrementMovement(statsByCode, row[0] != null ? String.valueOf(row[0]) : null, toLong(row[1]));
        }
        for (Object[] row : stockMovementRepository.countGroupedByToLocationCode()) {
            incrementMovement(statsByCode, row[0] != null ? String.valueOf(row[0]) : null, toLong(row[1]));
        }
    }

    private void incrementMovement(Map<String, LocationStats> statsByCode, String rawCode, long count) {
        String code = rawCode != null ? rawCode.trim().toUpperCase() : null;
        if (code == null || code.isBlank()) {
            return;
        }
        LocationStats stats = statsByCode.computeIfAbsent(code, ignored -> new LocationStats());
        stats.movementCount += count;
    }

    private long toLong(Object value) {
        if (value instanceof Number) {
            return ((Number) value).longValue();
        }
        return 0L;
    }

    private Map<String, LocationStats> buildLocationStatsByCode() {
        Map<String, LocationStats> statsByCode = new LinkedHashMap<>();
        aggregateProductStockLocations(statsByCode);
        aggregateMovementLocations(statsByCode);
        return statsByCode;
    }

    private StockLocationActiveResponse buildLocationSummary(String code, LocationStats stats, boolean configured, StockLocationJpa jpa) {
        Map<String, BigDecimal> quantityByBaseUnit = orderAndScaleBaseUnitTotals(
                stats != null ? stats.quantityByBaseUnit : Map.of()
        );

        return StockLocationActiveResponse.builder()
                .code(code)
                .label(jpa != null ? jpa.getLabel() : LocationDisplayHelper.toDisplayLabel(code))
                .type(jpa != null && jpa.getType() != null ? jpa.getType().name() : "CUSTOM")
                .kind(jpa != null && jpa.getKind() != null ? jpa.getKind().name() : null)
                .description(jpa != null ? jpa.getDescription() : null)
                .parentCode(jpa != null && jpa.getParent() != null ? jpa.getParent().getCode() : null)
                .displayOrder(jpa != null && jpa.getDisplayOrder() != null ? jpa.getDisplayOrder() : 0)
                .childrenCount(jpa != null ? (int) stockLocationRepository.countByParent_Id(jpa.getId()) : 0)
                .totalQuantity(sumQuantityByUnit(quantityByBaseUnit))
                .quantitySummary(buildLocationQuantitySummary(quantityByBaseUnit))
                .quantityByBaseUnit(quantityByBaseUnit)
                .productCount(stats != null ? stats.productCount : 0)
                .movementCount(stats != null ? stats.movementCount : 0)
                .configured(configured)
                .active(jpa != null ? (jpa.getActive() != null ? jpa.getActive() : false) : false)
                .build();
    }

    private Map<String, BigDecimal> orderAndScaleBaseUnitTotals(Map<String, BigDecimal> rawTotals) {
        Map<String, BigDecimal> normalized = new LinkedHashMap<>();
        if (rawTotals == null || rawTotals.isEmpty()) {
            return normalized;
        }

        rawTotals.entrySet().stream()
                .filter(entry -> safe(entry.getValue()).compareTo(BigDecimal.ZERO) > 0)
                .sorted(Comparator
                        .comparingInt((Map.Entry<String, BigDecimal> entry) -> unitSortRank(entry.getKey()))
                        .thenComparing(entry -> safeString(entry.getKey())))
                .forEach(entry -> {
                    String unit = entry.getKey() != null ? UnitNormalizer.normalize(entry.getKey()) : "";
                    if (unit.isBlank()) {
                        unit = UNIT_PIECE;
                    }
                    normalized.put(unit, scaleQuantity(entry.getValue()));
                });

        return normalized;
    }

    private BigDecimal sumQuantityByUnit(Map<String, BigDecimal> quantityByBaseUnit) {
        if (quantityByBaseUnit == null || quantityByBaseUnit.isEmpty()) {
            return BigDecimal.ZERO.setScale(3, RoundingMode.HALF_UP);
        }

        BigDecimal total = quantityByBaseUnit.values().stream()
                .map(this::safe)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return scaleQuantity(total);
    }

    private String buildLocationQuantitySummary(Map<String, BigDecimal> quantityByBaseUnit) {
        if (quantityByBaseUnit == null || quantityByBaseUnit.isEmpty()) {
            return "0 piece";
        }

        List<String> parts = quantityByBaseUnit.entrySet().stream()
                .map(entry -> formatQuantityWithUnit(entry.getValue(), entry.getKey()))
                .toList();

        return String.join(" | ", parts);
    }

    private int unitSortRank(String rawUnit) {
        String unit = rawUnit != null ? UnitNormalizer.normalize(rawUnit) : "";
        if (UNIT_PIECE.equals(unit)) {
            return 0;
        }
        if (UNIT_KG.equals(unit)) {
            return 1;
        }
        if (UNIT_L.equals(unit)) {
            return 2;
        }
        if (UNIT_M.equals(unit)) {
            return 3;
        }
        return 100;
    }

    private int sortRank(String code) {
        if (code == null) return Integer.MAX_VALUE;
        String normalized = code.trim().toUpperCase();
        if (LocationCodePolicy.MAGASIN.equals(normalized)) return 100;
        if ("RESERVE".equals(normalized)) return 101;
        if ("VEHICULE".equals(normalized)) return 102;
        return 200;
    }

    private Pageable safePageable(int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = size <= 0 ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);
        return PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.ASC, "code"));
    }

    private Pageable safeMovementPageable(int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = size <= 0 ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);
        return PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "timestamp"));
    }

    private Page<StockLocationProductQuantityResponse> paginate(List<StockLocationProductQuantityResponse> rows, Pageable pageable) {
        if (rows.isEmpty()) {
            return Page.empty(pageable);
        }

        int start = (int) pageable.getOffset();
        if (start >= rows.size()) {
            return new PageImpl<>(List.of(), pageable, rows.size());
        }

        int end = Math.min(start + pageable.getPageSize(), rows.size());
        return new PageImpl<>(rows.subList(start, end), pageable, rows.size());
    }

    private Map<String, BigDecimal> fallbackDistribution(StockInfo stockInfo) {
        Map<String, BigDecimal> distribution = new LinkedHashMap<>();
        if (stockInfo == null) {
            return distribution;
        }

        String location = stockInfo.getLocalisation() != null ? stockInfo.getLocalisation().trim().toUpperCase() : null;
        BigDecimal quantity = safe(stockInfo.getQuantiteActuelle());
        if (location != null && !location.isBlank() && quantity.compareTo(BigDecimal.ZERO) > 0) {
            distribution.put(location, quantity);
        }
        return distribution;
    }

    private BigDecimal toBaseQuantity(BigDecimal quantity, String unit, StockUnitConverter.UnitViewSnapshot snapshot) {
        if (snapshot == null || snapshot.factorToBase() == null) {
            throw new DomainException("Conversion vers l'unite de base indisponible");
        }

        String normalizedUnit = unit != null ? UnitNormalizer.normalize(unit) : "";
        BigDecimal factor = snapshot.factorToBase().get(normalizedUnit);
        if (factor == null || factor.compareTo(BigDecimal.ZERO) <= 0) {
            throw new DomainException("Conversion vers l'unite de base indisponible pour l'unite " + normalizedUnit);
        }

        return safe(quantity).multiply(factor).setScale(6, RoundingMode.HALF_UP);
    }

    private String formatQuantityWithUnit(BigDecimal quantity, String unit) {
        BigDecimal scaled = safe(quantity).setScale(3, RoundingMode.HALF_UP).stripTrailingZeros();
        String unitLabel = unit != null ? UnitNormalizer.normalize(unit) : "";
        return scaled.toPlainString() + (unitLabel.isBlank() ? "" : " " + unitLabel);
    }

    private BigDecimal scaleQuantity(BigDecimal quantity) {
        return safe(quantity).setScale(3, RoundingMode.HALF_UP);
    }

    private BigDecimal toBigDecimal(Object value) {
        if (value == null) {
            return BigDecimal.ZERO;
        }
        if (value instanceof BigDecimal) {
            return (BigDecimal) value;
        }
        if (value instanceof Number) {
            return BigDecimal.valueOf(((Number) value).doubleValue());
        }
        return BigDecimal.ZERO;
    }

    private BigDecimal safe(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }

    private String safeString(String value) {
        return value != null ? value.trim() : "";
    }

    private String firstNonBlank(String first, String second) {
        if (first != null && !first.isBlank()) {
            return first;
        }
        return second;
    }

    private static LocationType parseLocationType(String raw) {
        if (raw == null || raw.isBlank()) return LocationType.CUSTOM;
        try {
            return LocationType.valueOf(raw.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            return LocationType.CUSTOM;
        }
    }

    private static final class LocationStats {
        private final Map<String, BigDecimal> quantityByBaseUnit = new LinkedHashMap<>();
        private int productCount = 0;
        private long movementCount = 0;
    }
}



