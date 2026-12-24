package ch.sghaier.mystocky.sales;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.sales.api.InvoiceMutationSupportPort;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.sales.api.InvoiceSignaturePort;
import ch.sghaier.mystocky.sales.application.invoice.ValidateInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.ValidateInvoiceUseCase;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ValidateInvoiceUseCaseTest {
    @Mock private InvoiceRepositoryPort invoices;
    @Mock private InvoiceMutationSupportPort support;
    @Mock private InvoiceSignaturePort signature;

    private ValidateInvoiceUseCase useCase;

    @BeforeEach
    void setUp() {
        useCase = new ValidateInvoiceUseCase(invoices, support, signature);
    }

    @Test
    void validatesPendingSaleWithoutApplyingPurchaseStockWriter() {
        Facture invoice = pending(TypeFacture.VENTE);
        when(invoices.findById("invoice-sale")).thenReturn(Optional.of(invoice));
        when(invoices.save(invoice)).thenReturn(invoice);

        Facture result = useCase.execute(new ValidateInvoiceCommand("invoice-sale", "agent-a", false));

        assertSame(invoice, result);
        verify(support).prepareValidationSession(invoice, "agent-a", false);
        verify(support).prepareExisting(invoice);
        verify(support).validateSaleBeforePayment(invoice, "agent-a");
        verify(support, never()).processPurchaseStock(invoice, "agent-a");
        verify(signature).refresh(invoice, "agent-a", "FACTURE_WORKFLOW_VALIDATION");
        verify(invoices).save(invoice);
    }

    @Test
    void validatesPendingPurchaseUsingTheExistingStockEntryPath() {
        Facture invoice = pending(TypeFacture.ACHAT);
        when(invoices.findById("invoice-purchase")).thenReturn(Optional.of(invoice));
        when(invoices.save(invoice)).thenReturn(invoice);

        useCase.execute(new ValidateInvoiceCommand("invoice-purchase", "agent-a", false));

        verify(support).prepareValidationSession(invoice, "agent-a", false);
        verify(support).prepareExisting(invoice);
        verify(support).processPurchaseStock(invoice, "agent-a");
        verify(support, never()).validateSaleBeforePayment(invoice, "agent-a");
        verify(signature).refresh(invoice, "agent-a", "FACTURE_WORKFLOW_VALIDATION");
    }

    @Test
    void repeatedValidationOfValidatedInvoiceReturnsWithoutNewWritesOrEffects() {
        Facture invoice = pending(TypeFacture.VENTE);
        invoice.setStatut(FactureStatus.VALIDEE);
        when(invoices.findById("invoice-sale")).thenReturn(Optional.of(invoice));

        assertSame(invoice, useCase.execute(new ValidateInvoiceCommand("invoice-sale", "admin", true)));

        verify(support, never()).prepareValidationSession(invoice, "admin", true);
        verify(support, never()).prepareExisting(invoice);
        verify(support, never()).validateSaleBeforePayment(invoice, "admin");
        verify(support, never()).processPurchaseStock(invoice, "admin");
        verify(signature, never()).refresh(invoice, "admin", "FACTURE_WORKFLOW_VALIDATION");
        verify(invoices, never()).save(invoice);
    }

    @Test
    void incompatibleStateIsRejectedWithoutMutation() {
        Facture invoice = pending(TypeFacture.VENTE);
        invoice.setStatut(FactureStatus.ANNULEE);
        when(invoices.findById("invoice-sale")).thenReturn(Optional.of(invoice));

        assertThrows(ConflictException.class,
                () -> useCase.execute(new ValidateInvoiceCommand("invoice-sale", "admin", true)));

        verify(support, never()).prepareExisting(invoice);
        verify(invoices, never()).save(invoice);
    }

    @Test
    void missingInvoiceIsNotFound() {
        when(invoices.findById("missing")).thenReturn(Optional.empty());
        assertThrows(NotFoundException.class,
                () -> useCase.execute(new ValidateInvoiceCommand("missing", "admin", true)));
    }

    private Facture pending(TypeFacture type) {
        Facture invoice = Facture.builder()
                .id(type == TypeFacture.VENTE ? "invoice-sale" : "invoice-purchase")
                .type(type)
                .statut(FactureStatus.EN_ATTENTE)
                .build();
        return invoice;
    }
}
