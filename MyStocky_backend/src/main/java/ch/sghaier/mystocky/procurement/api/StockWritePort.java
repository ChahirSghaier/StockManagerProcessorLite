package ch.sghaier.mystocky.procurement.api;

public interface StockWritePort {
    ReceiptResult recordReceipt(String productId, String locationCode, String unit,
                                double quantity, String referenceType, String referenceId);

    record ReceiptResult(String movementId, boolean success, String errorMessage) {
        public static ReceiptResult success(String movementId) {
            return new ReceiptResult(movementId, true, null);
        }
        public static ReceiptResult failure(String error) {
            return new ReceiptResult(null, false, error);
        }
    }
}
