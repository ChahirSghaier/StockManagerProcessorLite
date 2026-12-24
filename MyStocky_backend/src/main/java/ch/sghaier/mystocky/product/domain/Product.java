package ch.sghaier.mystocky.product.domain;

import java.util.Objects;

public record Product(
        ProductId id,
        ProductIdentity identity,
        ProductStatus status,
        Unit baseUnit,
        UnitHierarchy unitHierarchy,
        Packaging packaging
) {
    public Product {
        Objects.requireNonNull(id, "id is required");
        Objects.requireNonNull(identity, "identity is required");
        Objects.requireNonNull(status, "status is required");
        Objects.requireNonNull(baseUnit, "baseUnit is required");
        Objects.requireNonNull(unitHierarchy, "unitHierarchy is required");
        Objects.requireNonNull(packaging, "packaging is required");
        if (!baseUnit.equals(unitHierarchy.baseUnit())) {
            throw new IllegalArgumentException("Product baseUnit must match hierarchy baseUnit");
        }
    }

    public Product withIdentity(ProductIdentity updated) {
        return new Product(id, updated, status, baseUnit, unitHierarchy, packaging);
    }

    public Product withStructure(Unit base, Packaging updatedPackaging) {
        return new Product(id, identity, status, base, UnitHierarchy.from(base, updatedPackaging), updatedPackaging);
    }
}
