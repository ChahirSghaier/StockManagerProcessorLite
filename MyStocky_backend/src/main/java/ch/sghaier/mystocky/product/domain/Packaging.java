package ch.sghaier.mystocky.product.domain;

import java.util.List;

public record Packaging(List<PackagingRelation> relations) {
    public Packaging {
        relations = relations == null ? List.of() : List.copyOf(relations);
    }

    public static Packaging empty() {
        return new Packaging(List.of());
    }
}
