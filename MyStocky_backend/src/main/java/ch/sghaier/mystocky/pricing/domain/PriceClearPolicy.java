package ch.sghaier.mystocky.pricing.domain;

import java.util.Arrays;
import java.util.Set;

/** Explicit allowlist; fields without a confirmed clear rule are denied by default. */
public record PriceClearPolicy(Set<PriceField> clearableFields) {
    public PriceClearPolicy {
        clearableFields = clearableFields == null ? Set.of() : Set.copyOf(clearableFields);
    }

    public static PriceClearPolicy none() {
        return new PriceClearPolicy(Set.of());
    }

    public static PriceClearPolicy of(PriceField... fields) {
        return new PriceClearPolicy(fields == null ? Set.of() : Set.copyOf(Arrays.asList(fields)));
    }

    public boolean allows(PriceField field) {
        return clearableFields.contains(field);
    }
}
