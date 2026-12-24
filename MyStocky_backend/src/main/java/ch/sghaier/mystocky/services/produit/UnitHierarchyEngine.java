package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.ProductUnitHierarchyResponse;
import ch.sghaier.mystocky.dto.produit.MoneyV2PriceDto;
import ch.sghaier.mystocky.dto.produit.StockAvailabilityResponse;
import ch.sghaier.mystocky.dto.produit.UnitConversionAuditResponse;
import ch.sghaier.mystocky.dto.produit.UnitConversionRuleResponse;
import ch.sghaier.mystocky.dto.produit.UnitStockViewResponse;
import ch.sghaier.mystocky.dto.produit.UpdateProductUnitHierarchyRequest;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.entities.stock.ProductUnitHierarchy;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.entities.stock.UnitCode;
import ch.sghaier.mystocky.entities.stock.UnitConversionRule;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.pricing.api.ProductUnitPricingPort;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingUseCase;
import ch.sghaier.mystocky.pricing.application.ProductUnitPricingUseCase;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.utilities.LocationDisplayHelper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class UnitHierarchyEngine {

    private static final MathContext CONVERSION_CONTEXT = new MathContext(16, RoundingMode.HALF_UP);
    private static final int DISPLAY_SCALE = 3;

    private final StockUnitConverter stockUnitConverter;
    private final CommercialUnitSemanticsService commercialUnitSemanticsService;
    private final ProductJsonParser productJsonParser;
    private final ProductUnitPricingUseCase unitPricingUseCase;
    private final MoneyV2ProductPricingUseCase basePricingUseCase;

    @Autowired
    public UnitHierarchyEngine(StockUnitConverter stockUnitConverter,
                               CommercialUnitSemanticsService commercialUnitSemanticsService,
                               ProductJsonParser productJsonParser,
                               ProductUnitPricingUseCase unitPricingUseCase,
                               MoneyV2ProductPricingUseCase basePricingUseCase) {
        this.stockUnitConverter = stockUnitConverter;
        this.commercialUnitSemanticsService = commercialUnitSemanticsService;
        this.productJsonParser = productJsonParser;
        this.unitPricingUseCase = unitPricingUseCase;
        this.basePricingUseCase = basePricingUseCase;
    }

    /** Test compatibility constructor for legacy hierarchy-only behavior. */
    public UnitHierarchyEngine(StockUnitConverter stockUnitConverter,
                               CommercialUnitSemanticsService commercialUnitSemanticsService,
                               ProductJsonParser productJsonParser) {
        this(stockUnitConverter, commercialUnitSemanticsService, productJsonParser, null, null);
    }

    public record ConversionResult(
            String requestedUnit,
            BigDecimal requestedQuantity,
            String stockUnit,
            BigDecimal convertedQuantity,
            String equivalenceLabel
    ) {
    }

    // --- ProductJpa methods ---

    public ProductUnitHierarchy readHierarchy(ProductJpa jpa) {
        if (jpa == null) {
            return ProductUnitHierarchy.builder().baseUnit("piece").build();
        }
        Map<String, Object> attributs = productJsonParser.parseAttributs(jpa);
        ProductStockView stockView = ProductStockView.fromProductJpa(jpa);
        ProductUnitHierarchy hierarchy = ProductUnitHierarchy.fromProductAttributes(attributs);
        hierarchy.setBaseUnit(stockView.baseUnit());
        hierarchy.setRules(stockView.rules().stream()
                .map(rule -> UnitConversionRule.builder()
                        .fromUnit(rule.fromUnit())
                        .toUnit(rule.toUnit())
                        .factor(rule.factor())
                        .build())
                .toList());
        return hierarchy;
    }

    public ProductUnitHierarchyResponse toResponse(ProductJpa jpa) {
        ProductUnitHierarchy hierarchy = readHierarchy(jpa);
        StockUnitConverter.UnitViewSnapshot snapshot = stockUnitConverter.snapshotForProduct(ProductStockView.fromProductJpa(jpa));
        String baseUnit = snapshot.baseUnit();

        List<UnitConversionRuleResponse> rules = new ArrayList<>();
        if (hierarchy.getRules() != null) {
            for (UnitConversionRule rule : hierarchy.getRules()) {
                if (rule == null) {
                    continue;
                }
                String fromUnit = rule.getFromUnit() != null ? UnitNormalizer.normalize(rule.getFromUnit()) : "";
                BigDecimal factorToBase = snapshot.factorToBase().get(fromUnit);
                rules.add(UnitConversionRuleResponse.builder()
                        .fromUnit(fromUnit)
                        .fromUnitLabel(labelForUnit(fromUnit))
                        .toUnit(rule.getToUnit() != null ? UnitNormalizer.normalize(rule.getToUnit()) : "")
                        .toUnitLabel(labelForUnit(rule.getToUnit()))
                        .factor(rule.getFactor())
                        .factorToBase(factorToBase)
                        .build());
            }
        }

        String normalizedBaseUnit = UnitNormalizer.normalize(baseUnit);
        int unitPricingVersion = jpa.getUnitPricingSchemaVersion() == null ? 1 : jpa.getUnitPricingSchemaVersion();
        Map<String, BigDecimal> salePrices;
        Map<String, BigDecimal> purchasePrices;
        Map<String, MoneyV2PriceDto> saleMoney = Map.of();
        Map<String, MoneyV2PriceDto> purchaseMoney = Map.of();
        String currencyCode = jpa.getDevise();
        if (unitPricingVersion == 2) {
            if (unitPricingUseCase == null || basePricingUseCase == null) {
                throw new IllegalStateException("Money v2 unit pricing readers are not configured");
            }
            ProductId productId = new ProductId(jpa.getId());
            ProductUnitPricingPort.Snapshot units = unitPricingUseCase.read(productId);
            var base = basePricingUseCase.read(productId).pricing();
            Map<String, Money> sales = toMoneyMap(units.salePrices());
            Map<String, Money> purchases = toMoneyMap(units.purchasePrices());
            base.baseSalePrice().ifPresent(money -> sales.put(normalizedBaseUnit, money));
            base.purchasePrice().ifPresent(money -> purchases.put(normalizedBaseUnit, money));
            salePrices = amounts(sales);
            purchasePrices = amounts(purchases);
            saleMoney = metadata(sales);
            purchaseMoney = metadata(purchases);
            currencyCode = units.currency().code();
        } else {
            salePrices = new LinkedHashMap<>(hierarchy.getSalePrices() != null ? hierarchy.getSalePrices() : Map.of());
            salePrices.remove(normalizedBaseUnit);
            if (jpa.getPrixVente() != null) salePrices.put(normalizedBaseUnit, jpa.getPrixVente());
            purchasePrices = hierarchy.getPurchasePrices() != null
                    ? new LinkedHashMap<>(hierarchy.getPurchasePrices()) : new LinkedHashMap<>();
        }

        return ProductUnitHierarchyResponse.builder()
                .baseUnit(baseUnit)
                .baseUnitLabel(labelForUnit(baseUnit))
                .rules(rules)
                .availableUnits(buildAvailableUnits(snapshot))
                .salePrices(Map.copyOf(salePrices))
                .purchasePrices(Map.copyOf(purchasePrices))
                .unitPricingSchemaVersion(unitPricingVersion)
                .currencyCode(currencyCode)
                .salePriceMoneyByUnit(saleMoney)
                .purchasePriceMoneyByUnit(purchaseMoney)
                .purchasePricesStatus(unitPricingVersion == 2 ? (purchasePrices.isEmpty() ? "ABSENT" : "AVAILABLE")
                        : (purchasePrices.isEmpty() ? "ABSENT" : "LEGACY_UNKNOWN"))
                .conditioningSummary(commercialUnitSemanticsService.buildConditioningSummary(jpa))
                .build();
    }

    private Map<String, Money> toMoneyMap(Map<ch.sghaier.mystocky.product.domain.Unit, Money> source) {
        Map<String, Money> result = new LinkedHashMap<>();
        source.forEach((unit, money) -> result.put(unit.code(), money));
        return result;
    }

    private Map<String, BigDecimal> amounts(Map<String, Money> source) {
        Map<String, BigDecimal> result = new LinkedHashMap<>();
        source.forEach((unit, money) -> result.put(unit, money.amount()));
        return result;
    }

    private Map<String, MoneyV2PriceDto> metadata(Map<String, Money> source) {
        CurrencyScalePolicy policy = CurrencyScalePolicy.v1();
        Map<String, MoneyV2PriceDto> result = new LinkedHashMap<>();
        source.forEach((unit, money) -> {
            int scale = policy.scaleFor(money.currency());
            long minor = money.amount().movePointRight(scale).longValueExact();
            result.put(unit, new MoneyV2PriceDto(Long.toString(minor), money.currency().code(), scale,
                    money.priceBasis().name(), policy.version()));
        });
        return Map.copyOf(result);
    }

    public ConversionResult convertToStockUnit(ProductJpa jpa, BigDecimal quantity, String unit) {
        if (quantity == null) {
            return null;
        }

        String requestedUnit = unit != null ? unit.trim() : "";
        StockUnitConverter.ResolvedStockUnit resolved = stockUnitConverter
                .resolveToExistingStockUnitOrThrow(ProductStockView.fromProductJpa(jpa), requestedUnit);
        BigDecimal converted = resolved.convert(quantity);

        CommercialUnitSemanticsService.LineSemantic semantic = commercialUnitSemanticsService.describeLine(
                jpa,
                quantity.doubleValue(),
                requestedUnit,
                BigDecimal.ONE
        );

        return new ConversionResult(
                requestedUnit,
                quantity,
                resolved.resolvedUnit(),
                converted,
                semantic != null ? semantic.equivalenceLabel() : buildFallbackLabel(quantity, requestedUnit, converted, resolved.resolvedUnit())
        );
    }

    public StockAvailabilityResponse computeStockAvailability(ProductJpa jpa, String localisation) {
        if (jpa == null) {
            throw new NotFoundException("Produit introuvable");
        }

        ProductUnitHierarchy hierarchy = readHierarchy(jpa);
        StockUnitConverter.UnitViewSnapshot snapshot = stockUnitConverter.snapshotForProduct(ProductStockView.fromProductJpa(jpa));
        String baseUnit = hierarchy.getBaseUnit() != null ? hierarchy.getBaseUnit() : snapshot.baseUnit();

        BigDecimal quantityInBase = resolveQuantityInBase(jpa, baseUnit, localisation);
        List<UnitStockViewResponse> views = buildStockViews(snapshot, quantityInBase);

        return StockAvailabilityResponse.builder()
                .produitId(jpa.getId())
                .baseUnit(baseUnit)
                .baseUnitLabel(labelForUnit(baseUnit))
                .quantityInBase(scale(quantityInBase))
                .localisation(normalizeLocation(localisation))
                .views(views)
                .displaySummary(buildDisplaySummary(views))
                .build();
    }

    public BigDecimal resolvePriceForUnit(ProductJpa jpa, String unit, CommercialUnitSemanticsService.PricingMode mode) {
        ProductUnitHierarchy hierarchy = readHierarchy(jpa);
        String normalizedUnit = unit != null ? UnitNormalizer.normalize(unit) : "";
        String baseUnit = UnitNormalizer.normalize(hierarchy.getBaseUnit());
        if (mode == CommercialUnitSemanticsService.PricingMode.VENTE && normalizedUnit.equals(baseUnit)) {
            return jpa.getPrixVente();
        }
        Map<String, BigDecimal> configured = mode == CommercialUnitSemanticsService.PricingMode.ACHAT
                ? hierarchy.getPurchasePrices()
                : hierarchy.getSalePrices();

        if (configured != null && configured.containsKey(normalizedUnit)) {
            return configured.get(normalizedUnit);
        }

        List<ch.sghaier.mystocky.dto.produit.CommercialUnitPriceResponse> references =
                commercialUnitSemanticsService.buildReferencePrices(jpa, mode);
        return references.stream()
                .filter(ref -> normalizedUnit.equals(ref.getUnit() != null ? UnitNormalizer.normalize(ref.getUnit()) : ""))
                .map(ch.sghaier.mystocky.dto.produit.CommercialUnitPriceResponse::getAmount)
                .findFirst()
                .orElse(null);
    }

    // --- Existing methods unchanged (no Produit dependency) ---

    public ProductUnitHierarchy applyRequest(UpdateProductUnitHierarchyRequest request) {
        String baseUnit = request.getBaseUnit() != null ? UnitNormalizer.normalize(request.getBaseUnit()) : "";
        if (baseUnit.isBlank()) {
            throw new IllegalArgumentException("baseUnit obligatoire");
        }

        List<UnitConversionRule> rules = new ArrayList<>();
        if (request.getRules() != null) {
            for (var ruleRequest : request.getRules()) {
                if (ruleRequest == null) {
                    continue;
                }
                String fromUnit = ruleRequest.getFromUnit() != null ? UnitNormalizer.normalize(ruleRequest.getFromUnit()) : "";
                String toUnit = ruleRequest.getToUnit() != null ? UnitNormalizer.normalize(ruleRequest.getToUnit()) : "";
                if (fromUnit.isBlank() || toUnit.isBlank() || fromUnit.equals(toUnit)) {
                    throw new IllegalArgumentException("Regle de conversion invalide: " + fromUnit + " -> " + toUnit);
                }
                if (ruleRequest.getFactor() == null || ruleRequest.getFactor().compareTo(BigDecimal.ZERO) <= 0) {
                    throw new IllegalArgumentException("Factor doit etre positif pour " + fromUnit);
                }
                rules.add(UnitConversionRule.builder()
                        .fromUnit(fromUnit)
                        .toUnit(toUnit)
                        .factor(ruleRequest.getFactor())
                        .build());
            }
        }

        Map<String, BigDecimal> salePrices = normalizePriceMap(request.getSalePrices());
        Map<String, BigDecimal> purchasePrices = normalizePriceMap(request.getPurchasePrices());

        return ProductUnitHierarchy.builder()
                .baseUnit(baseUnit)
                .rules(rules)
                .salePrices(salePrices)
                .purchasePrices(purchasePrices)
                .build();
    }

    public void validateHierarchyAgainstStock(ProductUnitHierarchy hierarchy, Map<String, ?> stock) {
        if (hierarchy == null || hierarchy.getRules() == null || hierarchy.getRules().isEmpty()) {
            return;
        }

        String baseUnit = hierarchy.getBaseUnit() != null ? UnitNormalizer.normalize(hierarchy.getBaseUnit()) : "";
        if (stock == null || stock.isEmpty()) {
            return;
        }

        if (!stockContainsUnit(stock, baseUnit)) {
            throw new IllegalArgumentException(
                    "Unites composees autorisees uniquement quand l'unite de stock est '" + baseUnit + "'"
            );
        }
    }

    public UnitConversionAuditResponse toAuditResponse(ConversionResult result) {
        if (result == null) {
            return null;
        }
        return UnitConversionAuditResponse.builder()
                .uniteSaisie(result.requestedUnit())
                .quantiteSaisie(result.requestedQuantity())
                .uniteStock(result.stockUnit())
                .quantiteConvertie(result.convertedQuantity())
                .equivalenceLabel(result.equivalenceLabel())
                .build();
    }

    private BigDecimal resolveQuantityInBase(ProductJpa jpa, String baseUnit, String localisation) {
        Map<String, StockInfo> stock = productJsonParser.parseStock(jpa);
        if (stock == null || stock.isEmpty()) {
            return BigDecimal.ZERO;
        }

        StockInfo baseStock = findStockForUnit(stock, baseUnit);
        if (baseStock == null) {
            return BigDecimal.ZERO;
        }

        String normalizedLocation = normalizeLocation(localisation);
        if (normalizedLocation != null) {
            Map<String, BigDecimal> byLocation = baseStock.getQuantitesParLocalisation();
            if (byLocation != null && byLocation.containsKey(normalizedLocation)) {
                BigDecimal qty = byLocation.get(normalizedLocation);
                return qty != null ? qty : BigDecimal.ZERO;
            }
            return BigDecimal.ZERO;
        }

        return baseStock.getQuantiteActuelle() != null ? baseStock.getQuantiteActuelle() : BigDecimal.ZERO;
    }

    private StockInfo findStockForUnit(Map<String, StockInfo> stock, String baseUnit) {
        for (Map.Entry<String, StockInfo> entry : stock.entrySet()) {
            if (baseUnit.equals(entry.getKey() != null ? UnitNormalizer.normalize(entry.getKey()) : "")) {
                return entry.getValue();
            }
        }
        return stock.values().stream().findFirst().orElse(null);
    }

    private List<UnitStockViewResponse> buildStockViews(
            StockUnitConverter.UnitViewSnapshot snapshot,
            BigDecimal quantityInBase
    ) {
        List<UnitStockViewResponse> views = new ArrayList<>();
        Set<String> orderedUnits = new LinkedHashSet<>();
        orderedUnits.add(snapshot.baseUnit());
        snapshot.factorToBase().keySet().stream()
                .sorted((a, b) -> snapshot.factorToBase().get(b).compareTo(snapshot.factorToBase().get(a)))
                .forEach(orderedUnits::add);

        for (String unit : orderedUnits) {
            BigDecimal factor = snapshot.factorToBase().get(unit);
            if (factor == null || factor.compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }
            BigDecimal quantity = quantityInBase.divide(factor, DISPLAY_SCALE, RoundingMode.HALF_UP);
            views.add(UnitStockViewResponse.builder()
                    .unit(unit)
                    .label(labelForUnit(unit))
                    .quantity(scale(quantity))
                    .factorToBase(factor)
                    .build());
        }
        return views;
    }

    private String buildDisplaySummary(List<UnitStockViewResponse> views) {
        if (views == null || views.isEmpty()) {
            return "0";
        }
        List<String> parts = new ArrayList<>();
        for (UnitStockViewResponse view : views) {
            parts.add(formatQuantity(view.getQuantity()) + " " + view.getLabel());
        }
        return String.join(" | ", parts);
    }

    private List<String> buildAvailableUnits(StockUnitConverter.UnitViewSnapshot snapshot) {
        List<String> units = new ArrayList<>();
        units.add(snapshot.baseUnit());
        snapshot.factorToBase().entrySet().stream()
                .filter(entry -> !entry.getKey().equals(snapshot.baseUnit()))
                .sorted((a, b) -> b.getValue().compareTo(a.getValue()))
                .map(Map.Entry::getKey)
                .forEach(units::add);
        return units.stream().distinct().toList();
    }

    private Map<String, BigDecimal> normalizePriceMap(Map<String, BigDecimal> raw) {
        Map<String, BigDecimal> normalized = new LinkedHashMap<>();
        if (raw == null) {
            return normalized;
        }
        raw.forEach((unit, price) -> {
            String normalizedUnit = unit != null ? UnitNormalizer.normalize(unit) : "";
            if (!normalizedUnit.isBlank() && price != null && price.compareTo(BigDecimal.ZERO) > 0) {
                normalized.put(normalizedUnit, price);
            }
        });
        return normalized;
    }

    private boolean stockContainsUnit(Map<String, ?> stock, String baseUnit) {
        return stock.keySet().stream().anyMatch(key -> baseUnit.equals(key != null ? UnitNormalizer.normalize(key) : ""));
    }

    private String buildFallbackLabel(BigDecimal requested, String requestedUnit, BigDecimal converted, String stockUnit) {
        return formatQuantity(requested) + " " + labelForUnit(requestedUnit)
                + " = " + formatQuantity(converted) + " " + labelForUnit(stockUnit);
    }

    private String normalizeLocation(String localisation) {
        if (localisation == null || localisation.isBlank()) {
            return null;
        }
        return LocationDisplayHelper.normalizeCode(localisation);
    }

    private BigDecimal scale(BigDecimal value) {
        if (value == null) {
            return BigDecimal.ZERO;
        }
        return value.setScale(DISPLAY_SCALE, RoundingMode.HALF_UP);
    }

    private String formatQuantity(BigDecimal value) {
        return scale(value).stripTrailingZeros().toPlainString();
    }

    private String labelForUnit(String unit) {
        String normalized = unit != null ? UnitNormalizer.normalize(unit) : "";
        String label = UnitCode.getDisplayLabel(normalized);
        if (label == null || label.equals(normalized)) {
            return normalized.isBlank() ? "Unite"
                    : normalized.substring(0, 1).toUpperCase(java.util.Locale.ROOT) + normalized.substring(1);
        }
        return label;
    }

}
