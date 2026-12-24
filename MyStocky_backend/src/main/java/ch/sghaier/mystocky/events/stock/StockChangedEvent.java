package ch.sghaier.mystocky.events.stock;

public record StockChangedEvent(
        String productId,
        String locationCode,
        double quantity,
        String operation
) {
}
