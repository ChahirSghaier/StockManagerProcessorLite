package ch.sghaier.mystocky.product.api;

import ch.sghaier.mystocky.product.domain.ProductId;

import java.util.Set;

public interface ProductUnitStatePort {
    boolean hasStockMovements(ProductId id);
    boolean hasStockBalance(ProductId id);
    Set<String> stockUnits(ProductId id);
}
