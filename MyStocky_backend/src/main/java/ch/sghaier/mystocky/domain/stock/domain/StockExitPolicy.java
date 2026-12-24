package ch.sghaier.mystocky.domain.stock.domain;

public final class StockExitPolicy {

    private StockExitPolicy() {
    }

    public static boolean canRelease(String productId, String locationCode, double quantity, double availableQuantity) {
        return productId != null
                && locationCode != null
                && quantity > 0.0d
                && availableQuantity >= quantity;
    }
}
