package ch.sghaier.mystocky.sales.application.invoice;

import java.math.BigDecimal;

public record CorrectInvoiceFinancialsCommand(
        String invoiceId,
        BigDecimal correctedAmountDue,
        String reason,
        String actorId
) {}
