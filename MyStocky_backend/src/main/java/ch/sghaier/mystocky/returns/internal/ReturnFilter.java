package ch.sghaier.mystocky.returns.internal;

public record ReturnFilter(
    String search,
    String status,
    String returnDirection,
    String locationCode,
    String dateFrom,
    String dateTo
) {
    public static ReturnFilter empty() {
        return new ReturnFilter(null, null, null, null, null, null);
    }

    public boolean hasFilters() {
        return search != null || status != null || returnDirection != null
            || locationCode != null || dateFrom != null || dateTo != null;
    }
}
