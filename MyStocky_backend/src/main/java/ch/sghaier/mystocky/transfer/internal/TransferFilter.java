package ch.sghaier.mystocky.transfer.internal;

public record TransferFilter(
    String search,
    String status,
    String sourceLocation,
    String destinationLocation,
    String dateFrom,
    String dateTo
) {
    public static TransferFilter empty() {
        return new TransferFilter(null, null, null, null, null, null);
    }

    public boolean hasFilters() {
        return search != null || status != null || sourceLocation != null
            || destinationLocation != null || dateFrom != null || dateTo != null;
    }
}
