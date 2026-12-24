package ch.sghaier.mystocky.product.domain;

import ch.sghaier.mystocky.entities.stock.UnitCode;
import ch.sghaier.mystocky.utilities.UnitNormalizer;

public record Unit(String code) {
    public Unit {
        code = code == null ? "" : UnitNormalizer.normalize(code);
        if (code.isBlank()) {
            throw new IllegalArgumentException("Unit code is required");
        }
    }

    public boolean isKnown() {
        return UnitCode.fromAlias(code) != null;
    }
}
