package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import java.math.BigDecimal;

public record CreateInvoiceCommand(
        Facture draft,
        BigDecimal amountHt,
        BigDecimal tax,
        BigDecimal amountTtc,
        boolean pending,
        String actorId,
        boolean admin
) {}
