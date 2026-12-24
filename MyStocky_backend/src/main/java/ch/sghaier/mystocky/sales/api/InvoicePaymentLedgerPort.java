package ch.sghaier.mystocky.sales.api;

import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.entities.facture.RemboursementFacture;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public interface InvoicePaymentLedgerPort {
    void recordPayment(String invoiceId, BigDecimal amount, ModePaiement mode, FactureStatus status,
                       String reference, LocalDateTime createdAt);
    List<RemboursementFacture> findRefunds(String invoiceId);
    void recordRefund(String invoiceId, BigDecimal amount, ModePaiement mode, String reference,
                      LocalDateTime createdAt);
}
