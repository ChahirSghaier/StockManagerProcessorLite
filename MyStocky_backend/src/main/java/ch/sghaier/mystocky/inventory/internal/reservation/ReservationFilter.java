package ch.sghaier.mystocky.inventory.internal.reservation;

public record ReservationFilter(
    String search,
    String status,
    String productId,
    String locationCode,
    String dateFrom,
    String dateTo
) {
    public static ReservationFilter empty() {
        return new ReservationFilter(null, null, null, null, null, null);
    }

    public boolean hasFilters() {
        return search != null || status != null || productId != null
            || locationCode != null || dateFrom != null || dateTo != null;
    }
}
