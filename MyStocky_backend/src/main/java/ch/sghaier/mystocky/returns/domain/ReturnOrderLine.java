package ch.sghaier.mystocky.returns.domain;

public record ReturnOrderLine(
    String productId,
    String unit,
    double quantity,
    String originalMovementId,
    String reason,
    String sourceInvoiceReturnId
) {
    public ReturnOrderLine {
        if (quantity <= 0) throw new IllegalArgumentException("Return quantity must be positive");
    }

    public ReturnOrderLine(String productId, String unit, double quantity,
                           String originalMovementId, String reason) {
        this(productId, unit, quantity, originalMovementId, reason, null);
    }

}
