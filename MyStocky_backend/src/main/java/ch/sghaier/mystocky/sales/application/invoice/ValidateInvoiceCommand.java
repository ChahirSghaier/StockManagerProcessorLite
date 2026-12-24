package ch.sghaier.mystocky.sales.application.invoice;

public record ValidateInvoiceCommand(String invoiceId, String actorId, boolean admin) {}
