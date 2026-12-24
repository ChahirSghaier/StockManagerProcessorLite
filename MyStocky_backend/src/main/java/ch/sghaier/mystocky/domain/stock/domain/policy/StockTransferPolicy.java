package ch.sghaier.mystocky.domain.stock.domain.policy;

public final class StockTransferPolicy {

    private StockTransferPolicy() {
    }

    public static boolean canTransfer(String productId,
                                       String sourceLocation,
                                       String destinationLocation,
                                       double quantity,
                                       double availableQuantity) {
        return productId != null
                && sourceLocation != null
                && destinationLocation != null
                && !sourceLocation.equals(destinationLocation)
                && quantity > 0.0d
                && availableQuantity >= quantity;
    }
}
