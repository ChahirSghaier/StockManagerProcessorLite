package ch.sghaier.mystocky.product.domain;

public record ProductId(String value) {
    public ProductId {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("ProductId is required");
        }
        value = value.trim();
    }
}
