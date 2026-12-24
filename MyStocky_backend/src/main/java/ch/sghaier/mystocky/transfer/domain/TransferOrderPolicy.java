package ch.sghaier.mystocky.transfer.domain;

public class TransferOrderPolicy {

    public void validateExecute(TransferOrder transfer) {
        if (!transfer.status().canExecute()) {
            throw new IllegalStateException("Cannot execute transfer in state: " + transfer.status());
        }
        if (transfer.sourceLocationCode() == null || transfer.sourceLocationCode().isBlank()) {
            throw new IllegalStateException("Source location is required");
        }
        if (transfer.destinationLocationCode() == null || transfer.destinationLocationCode().isBlank()) {
            throw new IllegalStateException("Destination location is required");
        }
        if (transfer.sourceLocationCode().equals(transfer.destinationLocationCode())) {
            throw new IllegalStateException("Source and destination locations must differ");
        }
        if (transfer.lines().isEmpty()) {
            throw new IllegalStateException("Cannot execute transfer with no lines");
        }
    }

    public void validateCancel(TransferOrder transfer) {
        if (transfer.status().isTerminal()) {
            throw new IllegalStateException("Cannot cancel transfer in terminal state: " + transfer.status());
        }
    }

    public void validateStockMovementAllowed(TransferOrder transfer) {
        if (transfer.status() == TransferOrderStatus.CANCELLED) {
            throw new IllegalStateException(
                "Cannot produce StockMovement for cancelled transfer: " + transfer.id());
        }
    }
}
