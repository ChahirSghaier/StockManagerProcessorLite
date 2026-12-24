package ch.sghaier.mystocky.domain.spec;

public record ProduitFilter(
    String search,
    String categoryId,
    String statut
) {
    public static ProduitFilter empty() {
        return new ProduitFilter(null, null, null);
    }

    public boolean hasFilters() {
        return search != null || categoryId != null || statut != null;
    }
}
