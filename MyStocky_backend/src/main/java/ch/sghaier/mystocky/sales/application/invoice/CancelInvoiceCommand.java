package ch.sghaier.mystocky.sales.application.invoice;

public record CancelInvoiceCommand(String invoiceId, String motif, String actorId) {}
