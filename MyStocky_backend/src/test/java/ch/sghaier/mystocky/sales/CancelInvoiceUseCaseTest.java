package ch.sghaier.mystocky.sales;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.sales.api.InvoiceMutationSupportPort;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.sales.api.InvoiceSignaturePort;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceUseCase;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CancelInvoiceUseCaseTest {
    @Mock private InvoiceRepositoryPort invoices;
    @Mock private InvoiceMutationSupportPort support;
    @Mock private InvoiceSignaturePort signature;

    private CancelInvoiceUseCase useCase;

    @BeforeEach
    void setUp() {
        useCase = new CancelInvoiceUseCase(invoices, support, signature);
    }

    @Test
    void cancelsUnpaidSaleAndPersistsCancellationWithoutChangingItsType() {
        Facture invoice = invoice(TypeFacture.VENTE, FactureStatus.VALIDEE);
        when(invoices.findById("invoice-1")).thenReturn(Optional.of(invoice));
        when(invoices.save(invoice)).thenReturn(invoice);
        when(support.alreadyCancelledInvoiceError()).thenReturn("Facture déjà annulée");

        Facture result = useCase.execute(new CancelInvoiceCommand("invoice-1", "Client a changé d'avis", "admin"));

        assertSame(invoice, result);
        assertEquals(FactureStatus.ANNULEE, invoice.getStatut());
        assertEquals("admin", invoice.getAnnuleeParUserId());
        assertEquals("Client a changé d'avis", invoice.getMotifAnnulation());
        verify(support).applyCancellationStockSync(invoice, "admin");
        verify(support).refreshNature(invoice);
        verify(signature).refresh(invoice, "admin", "FACTURE_WORKFLOW");
        verify(invoices).save(invoice);
    }

    @Test
    void delegatesPurchaseCancellationStockEffectWithoutChangingTheWorkflowContract() {
        Facture invoice = invoice(TypeFacture.ACHAT, FactureStatus.VALIDEE);
        when(invoices.findById("invoice-1")).thenReturn(Optional.of(invoice));
        when(invoices.save(invoice)).thenReturn(invoice);
        when(support.alreadyCancelledInvoiceError()).thenReturn("Facture déjà annulée");

        useCase.execute(new CancelInvoiceCommand("invoice-1", null, "agent"));

        verify(support).applyCancellationStockSync(invoice, "agent");
        assertEquals(FactureStatus.ANNULEE, invoice.getStatut());
    }

    @Test
    void rejectsRepeatedCancellationBeforeStockOrPersistenceWrites() {
        Facture invoice = invoice(TypeFacture.VENTE, FactureStatus.ANNULEE);
        when(invoices.findById("invoice-1")).thenReturn(Optional.of(invoice));
        when(support.alreadyCancelledInvoiceError()).thenReturn("Facture déjà annulée");

        assertThrows(ConflictException.class,
                () -> useCase.execute(new CancelInvoiceCommand("invoice-1", "motif", "admin")));

        verify(support, never()).applyCancellationStockSync(invoice, "admin");
        verify(signature, never()).refresh(invoice, "admin", "FACTURE_WORKFLOW");
        verify(invoices, never()).save(invoice);
    }

    @Test
    void missingInvoiceIsNotFound() {
        when(invoices.findById("missing")).thenReturn(Optional.empty());

        assertThrows(NotFoundException.class,
                () -> useCase.execute(new CancelInvoiceCommand("missing", null, "admin")));
    }

    private Facture invoice(TypeFacture type, FactureStatus status) {
        return Facture.builder().id("invoice-1").type(type).statut(status).build();
    }
}
