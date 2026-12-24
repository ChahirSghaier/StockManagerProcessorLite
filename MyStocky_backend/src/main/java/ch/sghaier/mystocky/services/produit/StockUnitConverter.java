package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.entities.stock.UnitCode;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Service
@Slf4j
public class StockUnitConverter {

    private static final String DEFAULT_BASE_UNIT = "piece";
    private static final int CONVERSION_SCALE = 6;
    private static final MathContext CONVERSION_CONTEXT = new MathContext(16, RoundingMode.HALF_UP);


    public record ResolvedStockUnit(
            String requestedUnit,
            String resolvedUnit,
            BigDecimal ratioRequestedToResolved,
            boolean convertedByRule
    ) {
        public BigDecimal convert(BigDecimal quantity) {
            if (quantity == null) {
                return null;
            }

            if (UnitCode.isNaturalCountUnit(UnitNormalizer.normalize(requestedUnit)) && hasFractionalPart(quantity)) {
                throw new IllegalArgumentException(
                        "Quantite non valide pour l'unite " + requestedUnit + " : valeur entiere requise"
                );
            }

            BigDecimal converted = quantity.multiply(ratioRequestedToResolved, CONVERSION_CONTEXT)
                    .setScale(CONVERSION_SCALE, RoundingMode.HALF_UP);

            if (UnitCode.isNaturalCountUnit(UnitNormalizer.normalize(resolvedUnit)) && hasFractionalPart(converted)) {
                throw new IllegalArgumentException(
                        "Conversion invalide vers l'unite " + resolvedUnit + " : multiple entier requis"
                );
            }

            return converted;
        }
    }

    public record UnitViewSnapshot(
            String baseUnit,
            Map<String, BigDecimal> factorToBase
    ) {
    }

    public UnitViewSnapshot snapshotForProduct(ProductStockView view) {
        UnitSnapshot snapshot = buildSnapshot(view);
        return new UnitViewSnapshot(snapshot.baseUnit(), Map.copyOf(snapshot.factorToBase()));
    }

    public Optional<ResolvedStockUnit> tryResolveToExistingStockUnit(ProductStockView view, String requestedUnit) {
        UnitSnapshot snapshot = buildSnapshot(view);
        if (snapshot.stockUnitsByNormalized().isEmpty()) {
            return Optional.empty();
        }

        String requestedNormalized = UnitNormalizer.normalize(requestedUnit);
        if (requestedNormalized.isEmpty()) {
            return Optional.empty();
        }

        List<String> directMatches = snapshot.stockUnitsByNormalized().get(requestedNormalized);
        if (directMatches != null && !directMatches.isEmpty()) {
            if (directMatches.size() > 1) {
                throw new IllegalArgumentException(
                        "Unite ambigue : " + requestedUnit + " pour le produit " + snapshot.produitId()
                                + ". Unites disponibles: " + availableUnits(snapshot)
                );
            }
            return Optional.of(new ResolvedStockUnit(requestedUnit, directMatches.get(0), BigDecimal.ONE, false));
        }

        BigDecimal requestedFactor = snapshot.factorToBase().get(requestedNormalized);
        if (requestedFactor == null || requestedFactor.compareTo(BigDecimal.ZERO) <= 0) {
            return Optional.empty();
        }

        String targetNormalized = chooseTargetNormalizedUnit(snapshot);
        if (targetNormalized == null) {
            return Optional.empty();
        }

        BigDecimal targetFactor = snapshot.factorToBase().get(targetNormalized);
        if (targetFactor == null || targetFactor.compareTo(BigDecimal.ZERO) <= 0) {
            return Optional.empty();
        }

        List<String> targetMatches = snapshot.stockUnitsByNormalized().get(targetNormalized);
        if (targetMatches == null || targetMatches.isEmpty()) {
            return Optional.empty();
        }
        if (targetMatches.size() > 1) {
            throw new IllegalArgumentException(
                    "Unite cible ambigue : " + targetNormalized + " pour le produit " + snapshot.produitId()
                            + ". Unites disponibles: " + availableUnits(snapshot)
            );
        }

        BigDecimal ratio = requestedFactor.divide(targetFactor, CONVERSION_SCALE, RoundingMode.HALF_UP);
        return Optional.of(new ResolvedStockUnit(
                requestedUnit,
                targetMatches.get(0),
                ratio,
                !requestedNormalized.equals(targetNormalized)
        ));
    }

    public ResolvedStockUnit resolveToExistingStockUnitOrThrow(ProductStockView view, String requestedUnit) {
        return tryResolveToExistingStockUnit(view, requestedUnit)
                .orElseThrow(() -> new NotFoundException(
                        "Unite non trouvee : " + requestedUnit + " pour le produit " + view.productId()
                                + ". Unites disponibles: " + availableUnits(view)
                ));
    }

    public String availableUnits(ProductStockView view) {
        return availableUnits(buildSnapshot(view));
    }

    private String availableUnits(UnitSnapshot snapshot) {
        if (snapshot.stockUnitsByNormalized().isEmpty()) {
            return "-";
        }
        List<String> units = new ArrayList<>();
        snapshot.stockUnitsByNormalized().values().forEach(units::addAll);
        return String.join(", ", units);
    }

    private String chooseTargetNormalizedUnit(UnitSnapshot snapshot) {
        String base = snapshot.baseUnit();
        if (snapshot.stockUnitsByNormalized().containsKey(base) && snapshot.factorToBase().containsKey(base)) {
            return base;
        }

        List<String> candidates = snapshot.stockUnitsByNormalized().keySet().stream()
                .filter(unit -> snapshot.factorToBase().containsKey(unit))
                .toList();

        if (candidates.isEmpty()) {
            return null;
        }

        if (candidates.size() == 1) {
            return candidates.get(0);
        }

        List<String> factorOne = candidates.stream()
                .filter(unit -> BigDecimal.ONE.compareTo(snapshot.factorToBase().get(unit)) == 0)
                .toList();

        if (factorOne.size() == 1) {
            return factorOne.get(0);
        }

        throw new IllegalArgumentException(
                "Unite cible ambigue pour le produit " + snapshot.produitId()
                        + ". Definir l'unite de base dans attributs.unitSystem.baseUnit"
        );
    }

    private UnitSnapshot buildSnapshot(ProductStockView view) {
        Map<String, List<String>> stockUnitsByNormalized = new LinkedHashMap<>();
        if (view != null && view.stockUnitKeys() != null) {
            for (String unitKey : view.stockUnitKeys()) {
                String normalized = UnitNormalizer.normalize(unitKey);
                if (normalized.isEmpty()) {
                    continue;
                }
                stockUnitsByNormalized.computeIfAbsent(normalized, key -> new ArrayList<>()).add(unitKey);
            }
        }

        String baseUnit = view != null ? UnitNormalizer.normalize(view.baseUnit()) : DEFAULT_BASE_UNIT;
        if (baseUnit.isEmpty()) {
            baseUnit = stockUnitsByNormalized.keySet().stream().findFirst().orElse(DEFAULT_BASE_UNIT);
        }

        List<ProductStockView.UnitRule> rules = view != null ? view.rules() : List.of();

        Map<String, BigDecimal> factorToBase = new LinkedHashMap<>();
        factorToBase.put(baseUnit, BigDecimal.ONE);

        boolean changed = true;
        int guard = 0;
        int maxIterations = Math.max(8, rules.size() * 6);

        while (changed && guard < maxIterations) {
            changed = false;
            guard++;

            for (ProductStockView.UnitRule rule : rules) {
                BigDecimal fromFactor = factorToBase.get(rule.fromUnit());
                BigDecimal toFactor = factorToBase.get(rule.toUnit());

                if (fromFactor == null && toFactor != null) {
                    factorToBase.put(rule.fromUnit(), toFactor.multiply(rule.factor(), CONVERSION_CONTEXT));
                    changed = true;
                }
                if (toFactor == null && fromFactor != null) {
                    factorToBase.put(
                            rule.toUnit(),
                            fromFactor.divide(rule.factor(), CONVERSION_SCALE, RoundingMode.HALF_UP)
                    );
                    changed = true;
                }
            }
        }

        if (!rules.isEmpty()) {
            Set<String> allRuleUnits = new LinkedHashSet<String>();
            for (ProductStockView.UnitRule rule : rules) {
                allRuleUnits.add(rule.fromUnit());
                allRuleUnits.add(rule.toUnit());
            }
            for (String unit : allRuleUnits) {
                if (!factorToBase.containsKey(unit)) {
                    throw new IllegalStateException(
                            "Unite non resolue dans le graphe de conversion: '" + unit
                                    + "'. Verifiez que toutes les unites du packaging ont un chemin vers l'unite de base.");
                }
            }
        }

        factorToBase.putIfAbsent(baseUnit, BigDecimal.ONE);

        String produitId = view != null ? view.productId() : "-";
        return new UnitSnapshot(produitId, stockUnitsByNormalized, baseUnit, factorToBase);
    }

    private static boolean hasFractionalPart(BigDecimal value) {
        if (value == null) {
            return false;
        }
        return value.stripTrailingZeros().scale() > 0;
    }

    private record UnitSnapshot(
            String produitId,
            Map<String, List<String>> stockUnitsByNormalized,
            String baseUnit,
            Map<String, BigDecimal> factorToBase
    ) {
    }
}
