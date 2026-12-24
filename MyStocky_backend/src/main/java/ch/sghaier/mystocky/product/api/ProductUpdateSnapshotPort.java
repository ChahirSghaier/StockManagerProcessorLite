package ch.sghaier.mystocky.product.api;

import ch.sghaier.mystocky.product.domain.ProductId;

import java.util.Optional;

public interface ProductUpdateSnapshotPort {
    Optional<ProductUpdateSnapshot> findUpdateSnapshot(ProductId id);
}
