package ch.sghaier.mystocky.domain.stock.domain.policy;

public final class StockAdjustmentPolicy {

    private StockAdjustmentPolicy() {
    }

    public static boolean canAdjust(double quantityDelta, double currentQuantity) {
        return quantityDelta != 0.0d && currentQuantity + quantityDelta >= 0.0d;
    }
}
