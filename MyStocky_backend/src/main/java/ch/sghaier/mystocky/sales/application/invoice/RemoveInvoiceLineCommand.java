package ch.sghaier.mystocky.sales.application.invoice;

public record RemoveInvoiceLineCommand(String invoiceId, int index, String actorId) {}
