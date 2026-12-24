package ch.sghaier.mystocky.pricing.domain;

import java.util.Objects;

/** Explicit field intent for pricing changes; null is never an update instruction. */
public sealed interface PriceMutation<T>
        permits PriceMutation.Keep, PriceMutation.SetValue, PriceMutation.Clear {

    static <T> PriceMutation<T> keep() {
        return new Keep<>();
    }

    static <T> PriceMutation<T> set(T value) {
        return new SetValue<>(value);
    }

    static <T> PriceMutation<T> clear() {
        return new Clear<>();
    }

    record Keep<T>() implements PriceMutation<T> {}

    record SetValue<T>(T value) implements PriceMutation<T> {
        public SetValue {
            Objects.requireNonNull(value, "SET value is required");
        }
    }

    record Clear<T>() implements PriceMutation<T> {}
}
