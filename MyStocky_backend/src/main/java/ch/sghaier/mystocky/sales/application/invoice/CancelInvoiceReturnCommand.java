package ch.sghaier.mystocky.sales.application.invoice;

public record CancelInvoiceReturnCommand(
        String invoiceId,
        String returnId,
        String reason,
        String actorId) {
}
