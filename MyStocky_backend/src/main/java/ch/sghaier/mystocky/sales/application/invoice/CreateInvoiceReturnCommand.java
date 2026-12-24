package ch.sghaier.mystocky.sales.application.invoice;

import java.math.BigDecimal;

public record CreateInvoiceReturnCommand(
        String invoiceId,
        String productId,
        String unit,
        BigDecimal quantity,
        Integer lineIndex,
        String locationCode,
        String reason,
        String actorId,
        String idempotencyKey) {

    public CreateInvoiceReturnCommand(String invoiceId, String productId, String unit, BigDecimal quantity,
                                     Integer lineIndex, String locationCode, String reason, String actorId) {
        this(invoiceId, productId, unit, quantity, lineIndex, locationCode, reason, actorId, null);
    }
}
