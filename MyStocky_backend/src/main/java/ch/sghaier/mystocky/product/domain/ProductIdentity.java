package ch.sghaier.mystocky.product.domain;

public record ProductIdentity(
        String sku,
        String name,
        String description,
        String categoryId,
        String barcode
) {
}
