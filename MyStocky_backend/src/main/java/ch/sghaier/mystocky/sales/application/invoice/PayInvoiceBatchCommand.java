package ch.sghaier.mystocky.sales.application.invoice;

import java.util.List;

public record PayInvoiceBatchCommand(
        String invoiceId,
        String actorId,
        List<PayInvoiceCommand> payments
) {}
