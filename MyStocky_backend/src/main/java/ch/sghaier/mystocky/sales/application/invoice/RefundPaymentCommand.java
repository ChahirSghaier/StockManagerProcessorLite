package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.ModePaiement;
import java.math.BigDecimal;

public record RefundPaymentCommand(String invoiceId, String actorId, ModePaiement mode,
                                  BigDecimal amount, String idempotencyKey, String reference) {}
