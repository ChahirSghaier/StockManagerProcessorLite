package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import java.math.BigDecimal;

public record UpdateInvoiceCommand(
        String invoiceId,
        Facture changes,
        boolean linesSpecified,
        BigDecimal amountHt,
        BigDecimal tax,
        BigDecimal amountTtc,
        String actorId
) {}
