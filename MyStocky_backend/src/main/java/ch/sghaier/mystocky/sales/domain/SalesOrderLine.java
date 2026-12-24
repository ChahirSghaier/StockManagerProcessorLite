package ch.sghaier.mystocky.sales.domain;

public record SalesOrderLine(
    String productId,
    String unit,
    double quantity,
    String reservationId,
    boolean fulfilled
) {
    public SalesOrderLine withFulfilled() {
        return new SalesOrderLine(productId, unit, quantity, reservationId, true);
    }
}
