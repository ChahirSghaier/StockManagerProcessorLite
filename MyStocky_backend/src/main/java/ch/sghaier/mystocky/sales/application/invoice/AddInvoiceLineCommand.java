package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.LigneFacture;

public record AddInvoiceLineCommand(String invoiceId, LigneFacture line, String actorId) {}
