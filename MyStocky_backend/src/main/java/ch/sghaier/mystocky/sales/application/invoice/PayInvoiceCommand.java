package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.ModePaiement;
import java.math.BigDecimal;
import java.time.LocalDate;

public record PayInvoiceCommand(
        String invoiceId,
        String actorId,
        ModePaiement mode,
        BigDecimal amount,
        String reference,
        LocalDate dueDate,
        String idempotencyKey
) {}
