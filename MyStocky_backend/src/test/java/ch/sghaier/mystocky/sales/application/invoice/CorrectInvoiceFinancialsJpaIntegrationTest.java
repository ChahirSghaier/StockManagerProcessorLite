package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureNature;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceFinancialCorrectionRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaPaymentLedgerRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.procurement.api.ReceivingLocationPort;
import ch.sghaier.mystocky.repositories.FactureRepository;
import ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrectionPort;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceUseCase;
import ch.sghaier.mystocky.services.facture.InvoiceQueryService;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest
class CorrectInvoiceFinancialsJpaIntegrationTest {
    @Autowired
    private FactureRepository invoices;
    @Autowired
    private InvoiceFinancialCorrectionPort corrections;
    @Autowired
    private CorrectInvoiceFinancialsUseCase useCase;
    @Autowired
    private PayInvoiceUseCase payInvoiceUseCase;
    @Autowired
    private InvoiceQueryService invoiceQueryService;
    @Autowired
    private JpaInvoiceFinancialCorrectionRepository correctionRows;
    @Autowired
    private JpaStockMovementRepository stockMovements;
    @Autowired
    private JpaPaymentLedgerRepository paymentLedger;
    @MockBean
    private ReceivingLocationPort receivingLocationPort;

    private String invoiceId;

    @AfterEach
    void removeFixture() {
        if (invoiceId != null) {
            paymentLedger.deleteAll(paymentLedger.findByInvoice_IdOrderByCreatedAtAsc(invoiceId));
            correctionRows.deleteAll(correctionRows.findByInvoice_IdOrderByCreatedAtAscIdAsc(invoiceId));
            invoices.findById(invoiceId).ifPresent(invoices::delete);
        }
    }

    @Test
    void persistsLinkedCorrectionAndLeavesOriginalFinancialSnapshotUntouched() {
        invoiceId = "CORRECTION-" + UUID.randomUUID();
        Facture original = Facture.builder()
                .id(invoiceId)
                .type(TypeFacture.ACHAT)
                .nature(FactureNature.AUTRE)
                .numeroFacture(invoiceId)
                .dateEmission(LocalDate.now())
                .statut(FactureStatus.PARTIELLEMENT_PAYEE)
                .montantHT(new BigDecimal("84.034"))
                .tva(new BigDecimal("15.966"))
                .montantTTC(new BigDecimal("100.000"))
                .remiseGlobale(BigDecimal.ZERO)
                .montantPaye(new BigDecimal("20.000"))
                .build();
        invoices.save(original);
        long movementCountBeforeCorrection = stockMovements.count();

        var correction = useCase.execute(new CorrectInvoiceFinancialsCommand(
                invoiceId, new BigDecimal("90.000"), "Prix fournisseur rectifie", "buyer-1"));

        Facture reloaded = invoices.findById(invoiceId).orElseThrow();
        var history = corrections.findByInvoiceId(invoiceId);
        assertEquals(1, history.size());
        assertEquals(correction.id(), history.get(0).id());
        assertEquals(new BigDecimal("100.000"), reloaded.getMontantTTC());
        assertEquals(new BigDecimal("90.000"), reloaded.netAEncaisser());
        assertEquals(new BigDecimal("70.000"), reloaded.getResteAPayer());
        assertEquals(FactureStatus.PARTIELLEMENT_PAYEE, reloaded.getStatut());
        var response = invoiceQueryService.getFactureById(invoiceId);
        assertEquals(new BigDecimal("90.000"), response.getNetAEncaisser());
        assertEquals(new BigDecimal("70.000"), response.getResteAPayer());
        assertEquals(movementCountBeforeCorrection, stockMovements.count());

        assertThrows(ConflictException.class, () -> payInvoiceUseCase.execute(new PayInvoiceCommand(
                invoiceId, "buyer-1", ModePaiement.ESPECES, new BigDecimal("70.001"), null, null, null)));
        Facture paid = payInvoiceUseCase.execute(new PayInvoiceCommand(
                invoiceId, "buyer-1", ModePaiement.ESPECES, new BigDecimal("70.000"), null, null, null));
        assertEquals(FactureStatus.PAYEE, paid.getStatut());
        assertEquals(new BigDecimal("90.000"), paid.netAEncaisser());
        assertEquals(new BigDecimal("0.000"), paid.getResteAPayer());
        assertEquals(new BigDecimal("100.000"), paid.getMontantTTC());
        assertEquals(movementCountBeforeCorrection, stockMovements.count());
    }
}
