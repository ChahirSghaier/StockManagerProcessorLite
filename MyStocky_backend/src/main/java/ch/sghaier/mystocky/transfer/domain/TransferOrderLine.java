package ch.sghaier.mystocky.transfer.domain;

public record TransferOrderLine(
    String productId,
    String unit,
    double quantity
) {
    public TransferOrderLine {
        if (quantity <= 0) throw new IllegalArgumentException("Transfer quantity must be positive");
    }
}
