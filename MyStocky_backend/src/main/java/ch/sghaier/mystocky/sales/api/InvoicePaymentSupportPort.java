package ch.sghaier.mystocky.sales.api;

import ch.sghaier.mystocky.entities.facture.Facture;
import java.math.BigDecimal;

public interface InvoicePaymentSupportPort {
    boolean isAdmin();
    void preparePendingSaleForAdminPayment(Facture invoice, String actorId);
    void refreshNature(Facture invoice);
    void validateSalePaymentSession(String actorId, String invoiceSessionId);
    BigDecimal normalizeAmount(BigDecimal amount);
    String currencyCode();
    void applyFirstSaleStock(Facture invoice, String actorId);
    void recordSalePayment(String actorId, BigDecimal amount);
    void recordRefund(String actorId, BigDecimal amount);
    void notifyPayment(Facture invoice, String actorId, BigDecimal amount, BigDecimal remaining);
}
