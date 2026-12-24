package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.ProductUnitJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.utilities.UnitNormalizationLegacyMonitor;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;

@Service
@RequiredArgsConstructor
public class BaseUnitMigrationService {

    private static final Logger log = LoggerFactory.getLogger(BaseUnitMigrationService.class);

    private final JpaProductRepository productRepo;
    private final JpaProductUnitRepository productUnitRepo;
    private final JpaStockBalanceRepository stockBalanceRepo;
    private final JpaStockMovementRepository stockMovementRepo;
    private final ObjectMapper objectMapper;

    @Transactional
    public MigrationResult migrateBaseUnits() {
        List<ProductJpa> allProducts = productRepo.findAll();
        int updated = 0;
        int skipped = 0;
        int blockedByHistory = 0;
        int blockedByAmbiguity = 0;

        for (ProductJpa product : allProducts) {
            String current = product.getBaseUnit();
            String target = resolveBaseUnit(product);

            if (target == null) {
                skipped++;
                continue;
            }

            if (hasConflictingUnitSources(product, target)) {
                log.warn("Base unit migration skipped ambiguous product {}: base_unit={}, unit_system={}, "
                                + "attributes target={}, product_units disagree",
                        product.getId(), current, product.getUnitSystem(), target);
                blockedByAmbiguity++;
                continue;
            }

            if (target.equals(current)) {
                skipped++;
                continue;
            }

            if (hasStockHistory(product.getId())) {
                log.warn("Base unit migration skipped product {}: target {} differs from current {} "
                                + "while stock balances or movements exist; historical quantities were not converted",
                        product.getId(), target, current);
                blockedByHistory++;
                continue;
            }

            product.setBaseUnit(target);
            productRepo.save(product);
            updated++;
        }

        if (updated > 0) {
            log.info("Base unit migration: {} products updated, {} skipped, {} blocked by stock history, "
                    + "{} blocked by ambiguity", updated, skipped, blockedByHistory, blockedByAmbiguity);
        } else {
            log.info("Base unit migration: {} skipped, {} blocked by stock history, {} blocked by ambiguity",
                    skipped, blockedByHistory, blockedByAmbiguity);
        }
        return new MigrationResult(updated, skipped, blockedByHistory, blockedByAmbiguity);
    }

    private String resolveBaseUnit(ProductJpa product) {
        String fromAttributs = extractBaseUnitFromAttributs(product.getAttributs());
        if (fromAttributs != null) return normalizeUnit(fromAttributs);

        List<ProductUnitJpa> units = productUnitRepo.findByProduct_Id(product.getId());
        if (!units.isEmpty()) {
            ProductUnitJpa first = firstUnitByOrder(units);
            if (first.getUnitName() == null || first.getUnitName().isBlank()) return null;
            return normalizeUnit(first.getUnitName());
        }

        return null;
    }

    private boolean hasConflictingUnitSources(ProductJpa product, String target) {
        String legacyUnitSystem = product.getUnitSystem();
        if (legacyUnitSystem != null && !legacyUnitSystem.isBlank()
                && !normalizeUnit(legacyUnitSystem).equals(target)) {
            return true;
        }

        List<ProductUnitJpa> units = productUnitRepo.findByProduct_Id(product.getId());
        if (units.isEmpty()) return false;
        String firstUnit = firstUnitByOrder(units).getUnitName();
        return firstUnit == null || firstUnit.isBlank() || !normalizeUnit(firstUnit).equals(target);
    }

    private ProductUnitJpa firstUnitByOrder(List<ProductUnitJpa> units) {
        return units.stream()
                .min(Comparator.comparingInt(unit -> unit.getSortOrder() != null
                        ? unit.getSortOrder() : Integer.MAX_VALUE))
                .orElseThrow();
    }

    private boolean hasStockHistory(String productId) {
        return !stockBalanceRepo.findByProduct_Id(productId).isEmpty()
                || stockMovementRepo.existsByProduct_Id(productId);
    }

    private String extractBaseUnitFromAttributs(String attributs) {
        if (attributs == null || attributs.isBlank() || "{}".equals(attributs)) return null;
        try {
            JsonNode root = objectMapper.readTree(attributs);
            JsonNode unitSystem = root.get("unitSystem");
            if (unitSystem != null) {
                JsonNode baseUnit = unitSystem.get("baseUnit");
                if (baseUnit != null && !baseUnit.isNull()) {
                    String val = baseUnit.asText();
                    if (!val.isBlank()) return val;
                }
            }
        } catch (Exception e) {
            log.warn("Failed to parse attributs JSON", e);
        }
        return null;
    }

    @Deprecated(since = "1.2", forRemoval = true)
    private static String normalizeUnit(String value) {
        UnitNormalizationLegacyMonitor.record("BaseUnitMigrationService", value);
        return UnitNormalizer.normalize(value);
    }

    public record MigrationResult(int updated, int skipped, int blockedByHistory, int blockedByAmbiguity) {}
}
