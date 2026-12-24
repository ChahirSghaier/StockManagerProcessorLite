package ch.sghaier.mystocky.services.rule;

public interface Overlay<T> {
    int order();
    T apply(ProductContextBuilder builder);
}
