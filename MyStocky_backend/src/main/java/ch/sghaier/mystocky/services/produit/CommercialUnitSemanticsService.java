package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.CommercialUnitPriceResponse;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.entities.stock.ProductUnitHierarchy;
import ch.sghaier.mystocky.entities.stock.UnitCode;
import ch.sghaier.mystocky.entities.stock.UnitConversionRule;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class CommercialUnitSemanticsService {

    private static final String UNIT_PIECE = "piece";
    private static final String UNIT_CARTON = "carton";
    private static final String UNIT_PALETTE = "palette";
    private static final String UNIT_U = "u";
    private static final String UNIT_KG = "kg";
    private static final String UNIT_G = "g";
    private static final String UNIT_MG = "mg";
    private static final String UNIT_L = "l";
    private static final String UNIT_ML = "ml";
    private static final String UNIT_M = "m";
    private static final String UNIT_MM = "mm";

    private static final MathContext PRICE_CONTEXT = new MathContext(16, RoundingMode.HALF_UP);
    private static final int DISPLAY_SCALE = 3;
    private static final String DEFAULT_BASE_UNIT = UNIT_PIECE;

    private final StockUnitConverter stockUnitConverter;
    private final ProductJsonParser productJsonParser;

    public CommercialUnitSemanticsService(StockUnitConverter stockUnitConverter, ProductJsonParser productJsonParser) {
        this.stockUnitConverter = stockUnitConverter;
        this.productJsonParser = productJsonParser;
    }

    public List<CommercialUnitPriceResponse> buildReferencePrices(ProductJpa jpa, PricingMode mode) {
        if (jpa == null) {
            return List.of();
        }

        BigDecimal basePrice = resolveBasePrice(jpa, mode);
        if (basePrice == null) {
            return List.of();
        }

        SemanticSnapshot snapshot = snapshotForProduct(jpa);
        if (snapshot.levels().isEmpty()) {
            return List.of();
        }

        Map<String, BigDecimal> configured = readConfiguredUnitPrices(jpa, mode);
        List<CommercialUnitPriceResponse> references = new ArrayList<>();

        for (CommercialLevel level : snapshot.levels()) {
            BigDecimal amount = level.unit().equals(snapshot.baseUnit())
                    ? basePrice
                    : configured.get(level.unit());
            if (amount == null) {
                amount = basePrice.multiply(level.factorToBase(), PRICE_CONTEXT);
            }

            references.add(CommercialUnitPriceResponse.builder()
                    .unit(level.unit())
                    .label(level.label())
                    .factorToBase(scale(level.factorToBase()))
                    .amount(scale(amount))
                    .build());
        }

        return references;
    }

    public List<String> buildConditioningSummary(ProductJpa jpa) {
        if (jpa == null) {
            return List.of();
        }

        SemanticSnapshot snapshot = snapshotForProduct(jpa);
        if (snapshot.levels().size() <= 1) {
            return List.of();
        }

        List<String> summary = new ArrayList<>();
        Map<String, BigDecimal> factorMap = snapshot.factorToBase();
        String baseUnit = snapshot.baseUnit();

        for (CommercialLevel level : snapshot.levels()) {
            if (level == null || UnitNormalizer.normalize(level.unit()).equals(baseUnit)) {
                continue;
            }
            summary.add("1 " + level.label().toLowerCase(Locale.ROOT)
                    + " = " + formatSummaryFactor(level.factorToBase())
                    + " " + UnitCode.getDisplayLabel(baseUnit).toLowerCase(Locale.ROOT));
        }

        BigDecimal piecesPerPalette = factorMap.get(UNIT_PALETTE);
        BigDecimal piecesPerCarton = factorMap.get(UNIT_CARTON);
        if (piecesPerPalette != null && piecesPerCarton != null
                && piecesPerPalette.compareTo(BigDecimal.ZERO) > 0
                && piecesPerCarton.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal palettesToCartons = piecesPerPalette.divide(
                    piecesPerCarton,
                    DISPLAY_SCALE + 3,
                    RoundingMode.HALF_UP
            );
            if (palettesToCartons.compareTo(BigDecimal.ZERO) > 0) {
                summary.add("1 palette = " + formatSummaryFactor(palettesToCartons) + " carton");
            }
        }

        return summary.stream().distinct().toList();
    }

    public LineSemantic describeLine(ProductJpa jpa, Double quantity, String unit, BigDecimal enteredUnitPrice) {
        if (jpa == null) {
            return null;
        }

        BigDecimal safeQuantity = toPositiveBigDecimal(quantity);
        BigDecimal safeUnitPrice = toPositiveBigDecimal(enteredUnitPrice);
        if (safeQuantity == null || safeUnitPrice == null) {
            return null;
        }

        SemanticSnapshot snapshot = snapshotForProduct(jpa);
        BigDecimal factorToBase = snapshot.factorToBase().get(UnitNormalizer.normalize(unit));
        if (factorToBase == null || factorToBase.compareTo(BigDecimal.ZERO) <= 0) {
            return null;
        }

        BigDecimal totalBaseQuantity = safeQuantity.multiply(factorToBase, PRICE_CONTEXT);
        BigDecimal baseUnitPrice = safeUnitPrice.divide(factorToBase, DISPLAY_SCALE + 3, RoundingMode.HALF_UP);

        String normalizedUnit = UnitNormalizer.normalize(unit);
        String baseUnit = snapshot.baseUnit();
        String equivalenceLabel = normalizedUnit.equals(baseUnit)
                ? formatQuantity(safeQuantity) + " " + UnitCode.getDisplayLabel(baseUnit).toLowerCase(Locale.ROOT)
                : formatQuantity(safeQuantity) + " " + UnitCode.getDisplayLabel(normalizedUnit).toLowerCase(Locale.ROOT)
                + " = " + formatQuantity(totalBaseQuantity) + " " + UnitCode.getDisplayLabel(baseUnit).toLowerCase(Locale.ROOT);

        return new LineSemantic(
                normalizedUnit,
                UnitCode.getDisplayLabel(normalizedUnit),
                baseUnit,
                UnitCode.getDisplayLabel(baseUnit),
                scale(baseUnitPrice),
                scale(totalBaseQuantity),
                equivalenceLabel
        );
    }

    public String buildQuantityDisplay(ProductJpa jpa, BigDecimal quantityInBase, String baseUnit) {
        SemanticSnapshot snapshot = jpa == null
                ? snapshotForUnitHierarchy(null, baseUnit)
                : snapshotForProduct(jpa);

        String normalizedBaseUnit = UnitNormalizer.normalize(baseUnit);
        if (normalizedBaseUnit.isBlank()) {
            normalizedBaseUnit = snapshot.baseUnit();
        }
        if (normalizedBaseUnit.isBlank()) {
            normalizedBaseUnit = DEFAULT_BASE_UNIT;
        }

        BigDecimal safeQuantity = safe(quantityInBase);
        if (UNIT_PIECE.equals(normalizedBaseUnit) || UNIT_U.equals(normalizedBaseUnit)) {
            return buildPieceFamilyDisplay(safeQuantity, snapshot.factorToBase());
        }
        if (UNIT_KG.equals(normalizedBaseUnit)) {
            BigDecimal grams = safeQuantity.multiply(BigDecimal.valueOf(1000), PRICE_CONTEXT);
            BigDecimal milligrams = safeQuantity.multiply(BigDecimal.valueOf(1_000_000), PRICE_CONTEXT);
            return formatQuantityWithUnit(safeQuantity, UNIT_KG)
                    + " | " + formatQuantityWithUnit(grams, UNIT_G)
                    + " | " + formatQuantityWithUnit(milligrams, UNIT_MG);
        }
        if (UNIT_L.equals(normalizedBaseUnit)) {
            BigDecimal milliliters = safeQuantity.multiply(BigDecimal.valueOf(1000), PRICE_CONTEXT);
            return formatQuantityWithUnit(safeQuantity, UNIT_L)
                    + " | " + formatQuantityWithUnit(milliliters, UNIT_ML);
        }
        if (UNIT_M.equals(normalizedBaseUnit)) {
            BigDecimal millimeters = safeQuantity.multiply(BigDecimal.valueOf(1000), PRICE_CONTEXT);
            return formatQuantityWithUnit(safeQuantity, UNIT_M)
                    + " | " + formatQuantityWithUnit(millimeters, UNIT_MM);
        }

        return formatQuantityWithUnit(safeQuantity, normalizedBaseUnit);
    }

    public Map<String, BigDecimal> computeFactorsToBase(ProductUnitHierarchy hierarchy) {
        return snapshotForUnitHierarchy(hierarchy, DEFAULT_BASE_UNIT).factorToBase();
    }

    public enum PricingMode {
        ACHAT,
        VENTE
    }

    public record LineSemantic(
            String unit,
            String unitLabel,
            String baseUnit,
            String baseUnitLabel,
            BigDecimal baseUnitPrice,
            BigDecimal totalBaseQuantity,
            String equivalenceLabel
    ) {
    }


    public SemanticSnapshot externalSnapshotForProduct(ProductJpa jpa) {
        return snapshotForProduct(jpa);
    }

    private SemanticSnapshot snapshotForProduct(ProductJpa jpa) {
        StockUnitConverter.UnitViewSnapshot snapshot = stockUnitConverter.snapshotForProduct(ProductStockView.fromProductJpa(jpa));
        return snapshotFromFactorMap(snapshot.baseUnit(), snapshot.factorToBase());
    }

    private SemanticSnapshot snapshotForUnitHierarchy(ProductUnitHierarchy hierarchy, String fallbackBaseUnit) {
        String baseUnit = hierarchy != null ? UnitNormalizer.normalize(hierarchy.getBaseUnit()) : "";
        if (baseUnit.isBlank()) {
            baseUnit = UnitNormalizer.normalize(fallbackBaseUnit);
            if (baseUnit.isBlank()) baseUnit = DEFAULT_BASE_UNIT;
        }

        Map<String, BigDecimal> factors = new LinkedHashMap<>();
        factors.put(baseUnit, BigDecimal.ONE);

        List<UnitRuleDef> rules = parseHierarchyRules(hierarchy);
        boolean changed = true;
        int guard = 0;
        int maxIterations = Math.max(8, rules.size() * 6);

        while (changed && guard < maxIterations) {
            changed = false;
            guard += 1;

            for (UnitRuleDef rule : rules) {
                BigDecimal fromFactor = factors.get(rule.fromUnit());
                BigDecimal toFactor = factors.get(rule.toUnit());

                if (fromFactor == null && toFactor != null) {
                    factors.put(rule.fromUnit(), toFactor.multiply(rule.factor(), PRICE_CONTEXT));
                    changed = true;
                }
                if (toFactor == null && fromFactor != null) {
                    factors.put(rule.toUnit(), fromFactor.divide(rule.factor(), DISPLAY_SCALE + 3, RoundingMode.HALF_UP));
                    changed = true;
                }
            }
        }

        return snapshotFromFactorMap(baseUnit, factors);
    }

    private SemanticSnapshot snapshotFromFactorMap(String rawBaseUnit, Map<String, BigDecimal> factorToBase) {
        String baseUnit = UnitNormalizer.normalize(rawBaseUnit);
        if (baseUnit.isBlank()) {
            baseUnit = DEFAULT_BASE_UNIT;
        }

        Map<String, BigDecimal> safeFactors = new LinkedHashMap<>();
        if (factorToBase != null) {
            factorToBase.forEach((unit, factor) -> {
                String normalizedUnit = UnitNormalizer.normalize(unit);
                if (!normalizedUnit.isBlank() && factor != null && factor.compareTo(BigDecimal.ZERO) > 0) {
                    safeFactors.put(normalizedUnit, factor);
                }
            });
        }
        safeFactors.putIfAbsent(baseUnit, BigDecimal.ONE);

        final String resolvedBaseUnit = baseUnit;

        List<CommercialLevel> levels = new ArrayList<>();
        if (isPieceFamily(resolvedBaseUnit)) {
            addLevelIfPresent(levels, safeFactors, resolvedBaseUnit);
            addLevelIfPresent(levels, safeFactors, UNIT_CARTON);
            addLevelIfPresent(levels, safeFactors, UNIT_PALETTE);
        } else {
            levels.add(new CommercialLevel(resolvedBaseUnit, UnitCode.getDisplayLabel(resolvedBaseUnit), safeFactors.get(resolvedBaseUnit)));
            safeFactors.entrySet().stream()
                    .filter(entry -> !entry.getKey().equals(resolvedBaseUnit))
                    .sorted(Comparator.comparing(Map.Entry<String, BigDecimal>::getValue).reversed())
                    .forEach(entry -> levels.add(new CommercialLevel(
                            entry.getKey(),
                            UnitCode.getDisplayLabel(entry.getKey()),
                            entry.getValue()
                    )));
        }

        return new SemanticSnapshot(baseUnit, safeFactors, levels);
    }

    private void addLevelIfPresent(List<CommercialLevel> levels, Map<String, BigDecimal> factorMap, String unit) {
        String normalizedUnit = UnitNormalizer.normalize(unit);
        BigDecimal factor = factorMap.get(normalizedUnit);
        if (factor == null || factor.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }
        levels.add(new CommercialLevel(normalizedUnit, UnitCode.getDisplayLabel(normalizedUnit), factor));
    }

    private BigDecimal resolveBasePrice(ProductJpa jpa, PricingMode mode) {
        return mode == PricingMode.ACHAT ? jpa.getPrixAchat() : jpa.getPrixVente();
    }

    private Map<String, BigDecimal> readConfiguredUnitPrices(ProductJpa jpa, PricingMode mode) {
        Map<String, Object> attributes = productJsonParser.parseAttributs(jpa);
        if (attributes == null || attributes.isEmpty()) {
            return Map.of();
        }

        Map<?, ?> rawPricing = asMap(attributes.get("unitPricing"));
        if (rawPricing == null) {
            rawPricing = asMap(attributes.get("unitPrices"));
        }
        if (rawPricing == null || rawPricing.isEmpty()) {
            return Map.of();
        }

        Map<?, ?> modeMap = mode == PricingMode.ACHAT
                ? firstNonNullMap(rawPricing.get("achat"), rawPricing.get("purchase"))
                : firstNonNullMap(rawPricing.get("vente"), rawPricing.get("sale"), rawPricing.get("sales"));

        if (modeMap == null || modeMap.isEmpty()) {
            return Map.of();
        }

        Map<String, BigDecimal> normalized = new LinkedHashMap<>();
        for (Map.Entry<?, ?> entry : modeMap.entrySet()) {
            String unit = UnitNormalizer.normalize(String.valueOf(entry.getKey()));
            BigDecimal amount = toPositiveBigDecimal(entry.getValue());
            if (!unit.isBlank() && amount != null) {
                normalized.put(unit, amount);
            }
        }
        return normalized;
    }

    private Map<?, ?> firstNonNullMap(Object... values) {
        if (values == null) {
            return null;
        }
        for (Object value : values) {
            Map<?, ?> map = asMap(value);
            if (map != null) {
                return map;
            }
        }
        return null;
    }

    private Map<?, ?> asMap(Object raw) {
        return raw instanceof Map<?, ?> map ? map : null;
    }

    private List<UnitRuleDef> parseHierarchyRules(ProductUnitHierarchy hierarchy) {
        if (hierarchy == null || hierarchy.getRules() == null || hierarchy.getRules().isEmpty()) {
            return List.of();
        }

        List<UnitRuleDef> parsed = new ArrayList<>();
        for (UnitConversionRule rule : hierarchy.getRules()) {
            if (rule == null) continue;

            String fromUnit = UnitNormalizer.normalize(rule.getFromUnit());
            String toUnit = UnitNormalizer.normalize(rule.getToUnit());
            BigDecimal factor = rule.getFactor();

            if (fromUnit.isBlank() || toUnit.isBlank() || fromUnit.equals(toUnit) || factor == null) {
                continue;
            }

            parsed.add(new UnitRuleDef(fromUnit, toUnit, factor));
        }
        return parsed;
    }

    private String buildPieceFamilyDisplay(BigDecimal quantityInPiece, Map<String, BigDecimal> factorToBase) {
        if (hasFractionalPart(quantityInPiece)) {
            return formatQuantityWithUnit(quantityInPiece, UNIT_PIECE);
        }

        long totalPieces = quantityInPiece.setScale(0, RoundingMode.DOWN).longValue();
        long remaining = totalPieces;

        Long piecesPerPalette = toStrictPositiveNaturalNumber(factorToBase != null ? factorToBase.get(UNIT_PALETTE) : null);
        Long piecesPerCarton = toStrictPositiveNaturalNumber(factorToBase != null ? factorToBase.get(UNIT_CARTON) : null);

        long palettes = 0;
        long cartons = 0;
        if (piecesPerPalette != null && piecesPerPalette > 0) {
            palettes = remaining / piecesPerPalette;
            remaining = remaining % piecesPerPalette;
        }
        if (piecesPerCarton != null && piecesPerCarton > 0) {
            cartons = remaining / piecesPerCarton;
            remaining = remaining % piecesPerCarton;
        }

        List<String> parts = new ArrayList<>();
        if (palettes > 0) {
            parts.add(palettes + " palette(s)");
        }
        if (cartons > 0) {
            parts.add(cartons + " carton(s)");
        }
        if (remaining > 0 || parts.isEmpty()) {
            parts.add(remaining + " piece(s)");
        }

        return String.join(" + ", parts);
    }

    private Long toStrictPositiveNaturalNumber(BigDecimal value) {
        if (value == null || value.compareTo(BigDecimal.ZERO) <= 0 || hasFractionalPart(value)) {
            return null;
        }
        try {
            return value.longValueExact();
        } catch (ArithmeticException exception) {
            return null;
        }
    }

    private boolean hasFractionalPart(BigDecimal value) {
        return safe(value).stripTrailingZeros().scale() > 0;
    }

    private BigDecimal toPositiveBigDecimal(Object rawValue) {
        if (rawValue == null) {
            return null;
        }
        try {
            BigDecimal value = new BigDecimal(String.valueOf(rawValue));
            if (value.compareTo(BigDecimal.ZERO) <= 0) {
                return null;
            }
            return value;
        } catch (Exception exception) {
            return null;
        }
    }

    private BigDecimal scale(BigDecimal value) {
        return safe(value).setScale(DISPLAY_SCALE, RoundingMode.HALF_UP);
    }

    private BigDecimal safe(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }

    private String formatQuantity(BigDecimal value) {
        BigDecimal scaled = scale(value).stripTrailingZeros();
        return scaled.toPlainString();
    }

    private String formatQuantityWithUnit(BigDecimal quantity, String unit) {
        return formatQuantity(quantity) + " " + normalizeDisplayUnit(unit);
    }

    private String formatSummaryFactor(BigDecimal value) {
        BigDecimal safeValue = scale(value).stripTrailingZeros();
        return safeValue.toPlainString();
    }

    private boolean isPieceFamily(String unit) {
        String normalized = UnitNormalizer.normalize(unit);
        return UNIT_PIECE.equals(normalized);
    }

    private String normalizeDisplayUnit(String unit) {
        String normalized = UnitNormalizer.normalize(unit);
        return normalized.isBlank() ? UNIT_PIECE : normalized;
    }

    private record UnitRuleDef(String fromUnit, String toUnit, BigDecimal factor) {
    }

    private record CommercialLevel(String unit, String label, BigDecimal factorToBase) {
    }

    public record SemanticSnapshot(String baseUnit, Map<String, BigDecimal> factorToBase, List<CommercialLevel> levels) {
    }
}
