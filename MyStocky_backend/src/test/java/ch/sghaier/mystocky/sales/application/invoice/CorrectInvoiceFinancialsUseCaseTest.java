package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.repositories.FactureRepository;
import ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrection;
import ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrectionPort;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CorrectInvoiceFinancialsUseCaseTest {
    private final FactureRepository invoices = mock(FactureRepository.class);
    private final InvoiceFinancialCorrectionPort corrections = mock(InvoiceFinancialCorrectionPort.class);
    private final CorrectInvoiceFinancialsUseCase useCase =
            new CorrectInvoiceFinancialsUseCase(invoices, corrections);

    @Test
    void recordsFinancialCorrectionWithoutSavingTheSourceInvoice() {
        Facture invoice = Facture.builder()
                .id("invoice-1")
                .statut(FactureStatus.PARTIELLEMENT_PAYEE)
                .montantTTC(new BigDecimal("100.000"))
                .montantPaye(new BigDecimal("30.000"))
                .build();
        when(invoices.findById("invoice-1")).thenReturn(Optional.of(invoice));
        when(corrections.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        InvoiceFinancialCorrection result = useCase.execute(new CorrectInvoiceFinancialsCommand(
                "invoice-1", new BigDecimal("80.000"), "Correction tarifaire", "agent-1"));

        assertEquals(new BigDecimal("100.000"), result.amountBefore());
        assertEquals(new BigDecimal("80.000"), result.amountAfter());
        assertEquals(new BigDecimal("30.000"), result.paidAmountAtCorrection());
        assertEquals(new BigDecimal("70.000"), result.balanceBefore());
        assertEquals(new BigDecimal("50.000"), result.balanceAfter());
        assertEquals("agent-1", result.actorId());
        assertEquals("Correction tarifaire", result.reason());
        verify(invoices, never()).save(any());
        verify(corrections).save(any(InvoiceFinancialCorrection.class));
    }

    @Test
    void rejectsCorrectionThatWouldMakeExistingPaymentsExceedCorrectedAmount() {
        Facture invoice = Facture.builder()
                .id("invoice-paid")
                .statut(FactureStatus.PARTIELLEMENT_PAYEE)
                .montantTTC(new BigDecimal("100.000"))
                .montantPaye(new BigDecimal("95.000"))
                .build();
        when(invoices.findById(invoice.getId())).thenReturn(Optional.of(invoice));

        assertThrows(ConflictException.class, () -> useCase.execute(new CorrectInvoiceFinancialsCommand(
                invoice.getId(), new BigDecimal("90.000"), "Correction", "agent-1")));
        verify(corrections, never()).save(any());
        verify(invoices, never()).save(any());
    }

    @Test
    void rejectsCorrectionsToDraftsAndRequiresReason() {
        Facture draft = Facture.builder()
                .id("invoice-draft")
                .statut(FactureStatus.EN_ATTENTE)
                .montantTTC(new BigDecimal("100.000"))
                .build();
        when(invoices.findById(draft.getId())).thenReturn(Optional.of(draft));

        assertThrows(ConflictException.class, () -> useCase.execute(new CorrectInvoiceFinancialsCommand(
                draft.getId(), new BigDecimal("90.000"), "Motif", "agent-1")));
        assertThrows(IllegalArgumentException.class, () -> useCase.execute(new CorrectInvoiceFinancialsCommand(
                draft.getId(), new BigDecimal("90.000"), " ", "agent-1")));
        verify(corrections, never()).save(any());
    }
}
