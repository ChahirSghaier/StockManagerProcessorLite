package ch.sghaier.mystocky.transfer.domain.immediate;

import java.math.BigDecimal;

public record ImmediateTransferMovement(String transferId, String productId, String sku, String unit,
                                        BigDecimal quantity, String sourceLocationCode,
                                        String destinationLocationCode, String idempotencyKey,
                                        Direction direction) {
    public enum Direction { OUT, IN }
}
