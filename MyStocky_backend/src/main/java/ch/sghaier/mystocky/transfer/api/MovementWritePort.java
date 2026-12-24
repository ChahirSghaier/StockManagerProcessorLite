package ch.sghaier.mystocky.transfer.api;

public interface MovementWritePort {
    MovementResult writeOut(String productId, String locationCode, String unit,
                            double quantity, String referenceType, String referenceId);
    MovementResult writeIn(String productId, String locationCode, String unit,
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
