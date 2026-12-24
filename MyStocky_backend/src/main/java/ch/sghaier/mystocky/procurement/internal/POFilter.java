package ch.sghaier.mystocky.procurement.internal;

public record POFilter(
    String search,
    String status
) {
    public static POFilter empty() {
        return new POFilter(null, null);
    }

    public boolean hasFilters() {
        return search != null || status != null;
    }
}
