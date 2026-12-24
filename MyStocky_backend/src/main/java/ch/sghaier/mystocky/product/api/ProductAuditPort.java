package ch.sghaier.mystocky.product.api;

import ch.sghaier.mystocky.product.domain.Product;

public interface ProductAuditPort {
    void record(String action, String userId, Product product, String details);
}
