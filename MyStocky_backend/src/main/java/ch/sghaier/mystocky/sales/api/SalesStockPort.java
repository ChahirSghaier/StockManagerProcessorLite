package ch.sghaier.mystocky.sales.api;

public interface SalesStockPort {
    MovementResult writeOut(String productId, String locationCode, String unit,
                            double quantity, String referenceType, String referenceId);

    record MovementResult(String movementId, boolean success, String errorMessage) {
        public static MovementResult success(String movementId) {
            return new MovementResult(movementId, true, null);
        }
        public static MovementResult failure(String error) {
            return new MovementResult(null, false, error);
        }
    }
}
