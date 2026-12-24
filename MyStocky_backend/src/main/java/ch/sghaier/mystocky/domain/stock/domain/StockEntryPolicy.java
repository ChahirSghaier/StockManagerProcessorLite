package ch.sghaier.mystocky.domain.stock.domain;

public final class StockEntryPolicy {

    private StockEntryPolicy() {
    }

    public static boolean canAccept(String productId, String locationCode, double quantity) {
        return productId != null && locationCode != null && quantity > 0.0d;
    }
}
