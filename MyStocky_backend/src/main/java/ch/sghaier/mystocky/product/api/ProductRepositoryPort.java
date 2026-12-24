package ch.sghaier.mystocky.product.api;

import ch.sghaier.mystocky.product.domain.Product;
import ch.sghaier.mystocky.product.domain.ProductId;

import java.util.Map;
import java.util.Optional;

public interface ProductRepositoryPort {
    void lockForUnitChange(ProductId id);
    Optional<Product> findById(ProductId id);
    Optional<Product> findBySku(String sku);
    Product save(Product product, String modifiedBy, Map<String, Object> replacementAttributes, boolean persistStructure);
    Map<String, Object> findAttributes(ProductId id);
}
