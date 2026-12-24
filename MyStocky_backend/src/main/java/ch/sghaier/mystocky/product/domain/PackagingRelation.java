package ch.sghaier.mystocky.product.domain;

import java.math.BigDecimal;
import java.util.Objects;

public record PackagingRelation(Unit parent, Unit child, BigDecimal factor) {
    public PackagingRelation {
        Objects.requireNonNull(parent, "parent unit is required");
        Objects.requireNonNull(child, "child unit is required");
        Objects.requireNonNull(factor, "factor is required");
    }
}
