package ch.sghaier.mystocky.sales.api;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public interface InvoiceMutationSupportPort {
    String resolveNumberForCreate(TypeFacture type, LocalDate date, String requestedNumber);
    String resolveNumberForUpdate(Facture current, TypeFacture type, LocalDate date, String requestedNumber);
    void enrichLines(List<LigneFacture> lines);
    default void enrichLines(List<LigneFacture> lines, String invoiceCurrency) {
        enrichLines(lines);
    }
    void resolveSupplier(Facture invoice, String supplierId);
    void resolveCustomer(Facture invoice);
    void resolveSession(Facture invoice, String actorId, boolean pending, boolean admin);
    void prepareValidationSession(Facture invoice, String actorId, boolean admin);
    String pendingValidationError();
    String missingValidationSessionError();
    String alreadyCancelledInvoiceError();
    void prepareRequest(Facture invoice, BigDecimal amountHt, BigDecimal tax, BigDecimal amountTtc);
    void prepareExisting(Facture invoice);
    void validateSaleBeforePayment(Facture invoice, String actorId);
    void processPurchaseStock(Facture invoice, String actorId);
    void applyCancellationStockSync(Facture invoice, String actorId);
    void recordSaleIfNeeded(Facture invoice, String actorId);
    void refreshNature(Facture invoice);
}
