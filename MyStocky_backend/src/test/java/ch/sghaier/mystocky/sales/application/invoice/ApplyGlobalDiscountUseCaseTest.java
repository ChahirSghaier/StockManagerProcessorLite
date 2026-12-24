package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.repositories.FactureRepository;
import ch.sghaier.mystocky.sales.api.InvoiceSignaturePort;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ApplyGlobalDiscountUseCaseTest {
    private final FactureRepository invoices = mock(FactureRepository.class);
    private final InvoiceSignaturePort invoiceSignature = mock(InvoiceSignaturePort.class);
    private final ApplyGlobalDiscountUseCase useCase = new ApplyGlobalDiscountUseCase(invoices, invoiceSignature);

    @Test
    void appliesRoundedDiscountToDraftInvoiceAndSavesThroughPort() {
        Facture invoice = Facture.builder()
                .id("invoice-1")
                .statut(FactureStatus.EN_ATTENTE)
                .montantTTC(new BigDecimal("100.000"))
                .build();
        when(invoices.findById("invoice-1")).thenReturn(Optional.of(invoice));
        when(invoices.save(invoice)).thenReturn(invoice);

        Facture result = useCase.execute(new ApplyGlobalDiscountCommand(
                "invoice-1", new BigDecimal("5.0004"), "agent-1"));

        assertEquals(new BigDecimal("5.000"), result.getRemiseGlobale());
        assertEquals(new BigDecimal("100.000"), result.getMontantTTC());
        assertEquals(new BigDecimal("95.000"), result.netAEncaisser());
        verify(invoiceSignature).refresh(invoice, "agent-1", "FACTURE_GLOBAL_DISCOUNT");
        verify(invoices).save(invoice);
    }

    @Test
    void allowsExplicitZeroDiscountOnDraft() {
        Facture invoice = Facture.builder()
                .id("invoice-2")
                .statut(FactureStatus.EN_ATTENTE)
                .montantTTC(new BigDecimal("100.000"))
                .build();
        when(invoices.findById("invoice-2")).thenReturn(Optional.of(invoice));
        when(invoices.save(invoice)).thenReturn(invoice);

        useCase.execute(new ApplyGlobalDiscountCommand("invoice-2", BigDecimal.ZERO, "admin-1"));

        assertEquals(new BigDecimal("0.000"), invoice.getRemiseGlobale());
        verify(invoices).save(invoice);
    }

    @Test
    void rejectsDiscountAfterPayment() {
        Facture invoice = Facture.builder()
                .id("invoice-3")
                .statut(FactureStatus.VALIDEE)
                .montantTTC(new BigDecimal("100.000"))
                .montantPaye(BigDecimal.ONE)
                .build();
        when(invoices.findById("invoice-3")).thenReturn(Optional.of(invoice));

        assertThrows(ConflictException.class, () -> useCase.execute(
                new ApplyGlobalDiscountCommand("invoice-3", BigDecimal.ONE, "agent-1")));
    }

    @Test
    void rejectsDiscountOnValidatedInvoiceWithoutSaving() {
        Facture invoice = Facture.builder()
                .id("invoice-validated")
                .statut(FactureStatus.VALIDEE)
                .montantTTC(new BigDecimal("100.000"))
                .build();
        when(invoices.findById(invoice.getId())).thenReturn(Optional.of(invoice));

        assertThrows(ConflictException.class, () -> useCase.execute(
                new ApplyGlobalDiscountCommand(invoice.getId(), BigDecimal.ONE, "agent-1")));
        org.mockito.Mockito.verify(invoices, org.mockito.Mockito.never()).save(invoice);
    }

    @Test
    void rejectsDiscountOnPartiallyPaidInvoiceWithoutSaving() {
        Facture invoice = Facture.builder()
                .id("invoice-partial")
                .statut(FactureStatus.PARTIELLEMENT_PAYEE)
                .montantTTC(new BigDecimal("100.000"))
                .montantPaye(BigDecimal.ONE)
                .build();
        when(invoices.findById(invoice.getId())).thenReturn(Optional.of(invoice));

        assertThrows(ConflictException.class, () -> useCase.execute(
                new ApplyGlobalDiscountCommand(invoice.getId(), BigDecimal.ONE, "agent-1")));
        org.mockito.Mockito.verify(invoices, org.mockito.Mockito.never()).save(invoice);
    }

    @Test
    void rejectsDiscountOnPaidInvoiceWithoutSaving() {
        Facture invoice = Facture.builder()
                .id("invoice-paid")
                .statut(FactureStatus.PAYEE)
                .montantTTC(new BigDecimal("100.000"))
                .montantPaye(new BigDecimal("100.000"))
                .build();
        when(invoices.findById(invoice.getId())).thenReturn(Optional.of(invoice));

        assertThrows(ConflictException.class, () -> useCase.execute(
                new ApplyGlobalDiscountCommand(invoice.getId(), BigDecimal.ONE, "agent-1")));
        org.mockito.Mockito.verify(invoices, org.mockito.Mockito.never()).save(invoice);
    }

    @Test
    void rejectsDiscountEqualToGrossTtc() {
        Facture invoice = Facture.builder()
                .id("invoice-4")
                .statut(FactureStatus.EN_ATTENTE)
                .montantTTC(new BigDecimal("100.000"))
                .build();
        when(invoices.findById("invoice-4")).thenReturn(Optional.of(invoice));

        assertThrows(IllegalArgumentException.class, () -> useCase.execute(
                new ApplyGlobalDiscountCommand("invoice-4", new BigDecimal("100"), "agent-1")));
    }

    @Test
    void rejectsNegativeDiscountEvenWhenCalledOutsideRestValidation() {
        Facture invoice = Facture.builder()
                .id("invoice-5")
                .statut(FactureStatus.EN_ATTENTE)
                .montantTTC(new BigDecimal("100.000"))
                .build();
        when(invoices.findById("invoice-5")).thenReturn(Optional.of(invoice));

        assertThrows(IllegalArgumentException.class, () -> useCase.execute(
                new ApplyGlobalDiscountCommand("invoice-5", new BigDecimal("-0.001"), "agent-1")));
    }
}
