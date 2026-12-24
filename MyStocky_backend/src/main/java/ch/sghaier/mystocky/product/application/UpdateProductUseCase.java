package ch.sghaier.mystocky.product.application;

import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.pricing.api.ProductPricingPort;
import ch.sghaier.mystocky.pricing.domain.ProductPricing;
import ch.sghaier.mystocky.product.api.ProductAuditPort;
import ch.sghaier.mystocky.product.api.ProductCategoryPort;
import ch.sghaier.mystocky.product.api.ProductRepositoryPort;
import ch.sghaier.mystocky.product.api.ProductUnitStatePort;
import ch.sghaier.mystocky.product.domain.HierarchyRules;
import ch.sghaier.mystocky.product.domain.Packaging;
import ch.sghaier.mystocky.product.domain.Product;
import ch.sghaier.mystocky.product.domain.ProductAttributePolicy;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.product.domain.UnitHierarchy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.Objects;

@Service
public class UpdateProductUseCase {
    private final ProductRepositoryPort products;
    private final ProductPricingPort pricing;
    private final ProductCategoryPort categories;
    private final ProductUnitStatePort unitState;
    private final ProductAuditPort audit;

    public UpdateProductUseCase(ProductRepositoryPort products, ProductPricingPort pricing,
                                ProductCategoryPort categories, ProductUnitStatePort unitState, ProductAuditPort audit) {
        this.products = products;
        this.pricing = pricing;
        this.categories = categories;
        this.unitState = unitState;
        this.audit = audit;
    }

    @Transactional
    public Product execute(UpdateProductCommand command) {
        products.lockForUnitChange(command.productId());
        Product current = products.findById(command.productId())
                .orElseThrow(() -> new NotFoundException("Produit introuvable : " + command.productId().value()));
        if (!current.status().active()) throw new NotFoundException("Produit inactif : " + command.productId().value());

        var requestedIdentity = command.identity() == null ? current.identity() : command.identity();
        String requestedSku = requestedIdentity.sku();
        if (!Objects.equals(current.identity().sku(), requestedSku)) {
            products.findBySku(requestedSku)
                    .filter(existing -> !existing.id().equals(current.id()))
                    .ifPresent(existing -> { throw skuConflict(requestedSku, existing); });
        }
        String categoryId = requestedIdentity.categoryId();
        if (command.identity() != null && categoryId != null && !categoryId.isBlank() && !categories.exists(categoryId)) {
            throw new NotFoundException("Categorie introuvable : " + categoryId);
        }

        Map<String, Object> oldAttributes = products.findAttributes(current.id());
        ProductAttributePolicy.validateCompositeUpdate(command.attributes(), command.stock(), oldAttributes);
        Product updated = current.withIdentity(new ch.sghaier.mystocky.product.domain.ProductIdentity(
                requestedSku, requestedIdentity.name(), requestedIdentity.description(),
                categoryId == null || categoryId.isBlank() ? current.identity().categoryId() : categoryId,
                requestedIdentity.barcode()));

        if (command.attributes() != null) {
            Unit fallback = current.baseUnit();
            UnitHierarchy hierarchy = ProductAttributePolicy.fromAttributes(command.attributes(), fallback);
            Packaging packaging = new Packaging(ProductAttributePolicy.hierarchyRelations(command.attributes()));
            HierarchyRules.validate(hierarchy, packaging);
            enforceBaseUnitChange(current, hierarchy.baseUnit());
            validateStockUnit(current.id(), hierarchy, packaging);
            updated = updated.withStructure(hierarchy.baseUnit(), packaging);
        }

        products.save(updated, command.userId(), command.attributes(), command.attributes() != null);
        if (command.attributes() != null || command.pricingChange() != null) {
            ProductPricing currentPricing = pricing.findByProductId(current.id());
            if (command.attributes() != null) {
                currentPricing = currentPricing.withConfiguredUnitPrices(updated.baseUnit(),
                        ProductAttributePolicy.configuredPrices(command.attributes(), true),
                        ProductAttributePolicy.configuredPrices(command.attributes(), false));
            }
            if (command.pricingChange() != null) currentPricing = currentPricing.apply(command.pricingChange());
            pricing.save(current.id(), currentPricing, updated.baseUnit());
        }
        audit.record("update", command.userId(), updated, "Mise a jour produit");
        return updated;
    }

    private void enforceBaseUnitChange(Product current, Unit newBase) {
        if (current.baseUnit().equals(newBase)) return;
        if (unitState.hasStockBalance(current.id()) || unitState.hasStockMovements(current.id())) {
            throw new IllegalStateException("Impossible de modifier l'unite de base ('" + current.baseUnit().code()
                    + "' vers '" + newBase.code() + "') : ce produit possede un historique de mouvements ou une ligne de solde.");
        }
    }

    private void validateStockUnit(ProductId productId, UnitHierarchy hierarchy, Packaging packaging) {
        if (packaging.relations().isEmpty()) return;
        var stockUnits = unitState.stockUnits(productId);
        if (stockUnits == null || stockUnits.isEmpty()) return;
        boolean containsBase = stockUnits.stream()
                .map(ch.sghaier.mystocky.utilities.UnitNormalizer::normalize)
                .anyMatch(hierarchy.baseUnit().code()::equals);
        if (!containsBase) {
            throw new IllegalArgumentException("Unites composees autorisees uniquement quand l'unite de stock est '"
                    + hierarchy.baseUnit().code() + "'");
        }
    }

    private ConflictException skuConflict(String sku, Product existing) {
        if (!existing.status().active()) {
            return new ConflictException("Cette référence a déjà été utilisée par un produit archivé : " + sku,
                    "PRODUCT_SKU_ALREADY_USED_HISTORY", "sku");
        }
        return new ConflictException("SKU deja existant : " + sku, "PRODUCT_SKU_ALREADY_EXISTS", "sku");
    }
}
