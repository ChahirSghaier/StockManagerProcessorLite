package ch.sghaier.mystocky.product.application;

import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.pricing.api.ProductPricingPort;
import ch.sghaier.mystocky.pricing.api.ProductUnitPricingPort;
import ch.sghaier.mystocky.pricing.application.ProductUnitPricingUseCase;
import ch.sghaier.mystocky.pricing.domain.ProductPricing;
import ch.sghaier.mystocky.product.api.ProductAuditPort;
import ch.sghaier.mystocky.product.api.ProductRepositoryPort;
import ch.sghaier.mystocky.product.api.ProductUnitStatePort;
import ch.sghaier.mystocky.product.domain.HierarchyRules;
import ch.sghaier.mystocky.product.domain.Packaging;
import ch.sghaier.mystocky.product.domain.PackagingRelation;
import ch.sghaier.mystocky.product.domain.Product;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.product.domain.UnitHierarchy;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

@Service
public class ConfigureProductUnitsUseCase {
    private final ProductRepositoryPort products;
    private final ProductPricingPort pricing;
    private final ProductUnitPricingUseCase unitPricing;
    private final ProductUnitStatePort unitState;
    private final ProductAuditPort audit;

    public ConfigureProductUnitsUseCase(ProductRepositoryPort products, ProductPricingPort pricing,
                                        ProductUnitPricingUseCase unitPricing,
                                        ProductUnitStatePort unitState, ProductAuditPort audit) {
        this.products = products;
        this.pricing = pricing;
        this.unitPricing = unitPricing;
        this.unitState = unitState;
        this.audit = audit;
    }

    @Transactional
    public Product execute(ConfigureProductUnitsCommand command) {
        products.lockForUnitChange(command.productId());
        Product current = products.findById(command.productId())
                .orElseThrow(() -> new NotFoundException("Produit introuvable : " + command.productId().value()));
        if (!current.status().active()) throw new ConflictException("Produit inactif, modification impossible : " + command.productId().value());

        Unit base = new Unit(command.baseUnit());
        Packaging packaging = new Packaging(command.relations());
        UnitHierarchy hierarchy = UnitHierarchy.from(base, packaging);
        HierarchyRules.validate(hierarchy, packaging);
        if (!base.equals(current.baseUnit()) && hasStockHistory(current.id())) {
            throw new IllegalStateException("Impossible de modifier l'unite de base ('" + current.baseUnit().code()
                    + "' vers '" + base.code() + "') : ce produit possede un historique de mouvements ou une ligne de solde.");
        }
        validateAgainstStock(hierarchy, packaging, unitState.stockUnits(current.id()));

        ProductPricing currentPricing = pricing.findByProductId(current.id());
        Map<Unit, BigDecimal> salePrices = normalizePriceMap(command.salePrices());
        Map<Unit, BigDecimal> purchasePrices = normalizePriceMap(command.purchasePrices());
        ProductUnitPricingPort.Snapshot unitSnapshot = unitPricing.read(current.id());
        boolean pricesChanged = unitSnapshot.schemaVersion() == 2
                ? !sameMoneyPrices(unitSnapshot, salePrices, purchasePrices)
                : !sameLegacyPrices(currentPricing, base, salePrices, purchasePrices);
        if (pricesChanged && !command.qualifyLegacyPrices() && unitSnapshot.schemaVersion() == 1) {
            throw new ConflictException("Confirmez explicitement la qualification Money v2 des tarifs unitaires historiques");
        }

        Product updated = current.withStructure(base, packaging);
        products.save(updated, command.userId(), null, true);
        boolean explicitLegacyQualification = unitSnapshot.schemaVersion() == 1 && command.qualifyLegacyPrices();
        if ((pricesChanged && unitSnapshot.schemaVersion() == 2) || explicitLegacyQualification) {
            unitPricing.replace(current.id(), base.code(), command.salePrices(), command.purchasePrices(), true);
        } else if (pricesChanged) {
            // V1 storage is kept only for old, unchanged configurations; all changed values move to v2 explicitly.
            throw new ConflictException("Les tarifs unitaires modifiés doivent être qualifiés explicitement en Money v2");
        }
        audit.record("update_unit_hierarchy", command.userId(), updated, "Configuration unites produit");
        return updated;
    }

    private boolean sameLegacyPrices(ProductPricing current, Unit base, Map<Unit, BigDecimal> sales,
                                     Map<Unit, BigDecimal> purchases) {
        Map<Unit, BigDecimal> currentSales = new LinkedHashMap<>();
        current.configuredSalePrices().forEach((unit, money) -> {
            if (!unit.equals(base)) currentSales.put(unit, money.amount());
        });
        Map<Unit, BigDecimal> currentPurchases = new LinkedHashMap<>();
        current.configuredPurchasePrices().forEach((unit, money) -> {
            if (!unit.equals(base)) currentPurchases.put(unit, money.amount());
        });
        return sameAmounts(currentSales, sales) && sameAmounts(currentPurchases, purchases);
    }

    private boolean sameMoneyPrices(ProductUnitPricingPort.Snapshot current, Map<Unit, BigDecimal> sales,
                                    Map<Unit, BigDecimal> purchases) {
        return sameAmounts(current.salePrices(), sales) && sameAmounts(current.purchasePrices(), purchases);
    }

    private boolean sameAmounts(Map<Unit, ?> current, Map<Unit, BigDecimal> requested) {
        Map<Unit, BigDecimal> values = new LinkedHashMap<>();
        current.forEach((unit, money) -> {
            if (money instanceof BigDecimal amount) values.put(unit, amount);
            else if (money instanceof ch.sghaier.mystocky.pricing.domain.Money amount) values.put(unit, amount.amount());
        });
        if (!values.keySet().equals(requested.keySet())) return false;
        return values.entrySet().stream().allMatch(entry ->
                requested.get(entry.getKey()) != null && entry.getValue().compareTo(requested.get(entry.getKey())) == 0);
    }

    private boolean hasStockHistory(ProductId productId) {
        return unitState.hasStockBalance(productId) || unitState.hasStockMovements(productId);
    }

    private void validateAgainstStock(UnitHierarchy hierarchy, Packaging packaging, Set<String> stockUnits) {
        if (packaging.relations().isEmpty() || stockUnits == null || stockUnits.isEmpty()) return;
        boolean containsBase = stockUnits.stream()
                .map(UnitNormalizer::normalize)
                .anyMatch(hierarchy.baseUnit().code()::equals);
        if (!containsBase) {
            throw new IllegalArgumentException("Unites composees autorisees uniquement quand l'unite de stock est '"
                    + hierarchy.baseUnit().code() + "'");
        }
    }

    private Map<Unit, BigDecimal> normalizePriceMap(Map<String, BigDecimal> values) {
        Map<Unit, BigDecimal> result = new LinkedHashMap<>();
        values.forEach((unit, amount) -> {
            if (unit == null || unit.isBlank() || amount == null) return;
            if (amount.compareTo(BigDecimal.ZERO) < 0) throw new IllegalArgumentException("Le prix unitaire ne peut pas etre negatif");
            result.put(new Unit(unit), amount);
        });
        return result;
    }
}
