package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.entities.facture.PaiementFacture;
import ch.sghaier.mystocky.entities.facture.RemboursementFacture;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.sales.api.InvoicePaymentLedgerPort;
import ch.sghaier.mystocky.sales.api.InvoicePaymentSupportPort;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.sales.api.PaymentIdempotencyPort;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.Mockito;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RefundPaymentUseCaseTest {
    @Mock private InvoiceRepositoryPort invoices;
    @Mock private InvoicePaymentLedgerPort ledger;
    @Mock private InvoicePaymentSupportPort support;
    @Mock private PaymentIdempotencyPort idempotency;

    private final List<RemboursementFacture> refunds = new ArrayList<>();
    private RefundPaymentUseCase useCase;
    private Facture invoice;

    @BeforeEach
    void setUp() {
        useCase = new RefundPaymentUseCase(invoices, ledger, support, idempotency);
        invoice = Facture.builder()
                .id("invoice-1")
                .statut(FactureStatus.ANNULEE)
                .montantPaye(new BigDecimal("100"))
                .historiquePaiements(List.of(
                        PaiementFacture.builder().montant(new BigDecimal("40")).build(),
                        PaiementFacture.builder().montant(new BigDecimal("60")).build()))
                .build();
        when(invoices.findById("invoice-1")).thenReturn(Optional.of(invoice));
        Mockito.lenient().when(invoices.save(any(Facture.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(ledger.findRefunds("invoice-1")).thenAnswer(invocation -> new ArrayList<>(refunds));
        Mockito.lenient().doAnswer(invocation -> {
            BigDecimal amount = invocation.getArgument(1);
            ModePaiement mode = invocation.getArgument(2);
            String reference = invocation.getArgument(3);
            LocalDateTime timestamp = invocation.getArgument(4);
            refunds.add(RemboursementFacture.builder().montant(amount).modePaiement(mode)
                    .reference(reference).dateRemboursement(timestamp).build());
            return null;
        }).when(ledger).recordRefund(eq("invoice-1"), any(), any(), any(), any());
        Mockito.lenient().when(idempotency.hasProcessed(any())).thenReturn(false);
        Mockito.lenient().when(support.normalizeAmount(any())).thenAnswer(invocation ->
                ((BigDecimal) invocation.getArgument(0)).setScale(3, RoundingMode.HALF_UP));
    }

    @Test
    void supportsPartialAndFullRefundAcrossMultiplePayments() {
        Facture partial = useCase.execute(command("30", "refund-1"));
        assertEquals(0, partial.totalRefunded().compareTo(new BigDecimal("30")));
        assertEquals(0, partial.remainingToRefund().compareTo(new BigDecimal("70")));
        assertEquals(2, partial.getHistoriquePaiements().size());

        Facture full = useCase.execute(command("70", "refund-2"));
        assertEquals(0, full.totalRefunded().compareTo(new BigDecimal("100")));
        assertEquals(0, full.remainingToRefund().compareTo(BigDecimal.ZERO));
        assertEquals(2, full.getHistoriquePaiements().size());
        verify(ledger).recordRefund(eq("invoice-1"), eq(new BigDecimal("30.000")), eq(ModePaiement.ESPECES),
                eq("receipt-ref"), any());
        verify(ledger).recordRefund(eq("invoice-1"), eq(new BigDecimal("70.000")), eq(ModePaiement.ESPECES),
                eq("receipt-ref"), any());
        verify(support).recordRefund("agent-1", new BigDecimal("30.000"));
        verify(support).recordRefund("agent-1", new BigDecimal("70.000"));
    }

    @Test
    void rejectsRefundBeforeCancellationAndAmountsAboveAvailable() {
        invoice.setStatut(FactureStatus.PAYEE);
        assertThrows(ConflictException.class, () -> useCase.execute(command("10", null)));

        invoice.setStatut(FactureStatus.ANNULEE);
        assertThrows(ConflictException.class, () -> useCase.execute(command("101", null)));
        assertThrows(IllegalArgumentException.class, () -> useCase.execute(command("0", null)));
        assertThrows(IllegalArgumentException.class, () -> useCase.execute(command("-1", null)));

        verify(ledger, never()).recordRefund(any(), any(), any(), any(), any());
        verify(invoices, never()).save(any());
    }

    @Test
    void rejectsRefundWhenInvoiceHasNoPaidAmount() {
        invoice.setHistoriquePaiements(List.of());
        invoice.setMontantPaye(BigDecimal.ZERO);
        assertThrows(ConflictException.class, () -> useCase.execute(command("1", null)));
        verify(ledger, never()).recordRefund(any(), any(), any(), any(), any());
    }

    @Test
    void normalizesRefundAmountToMillimeBeforeValidationAndPersistence() {
        Facture refunded = useCase.execute(command("0.0005", null));

        assertEquals(0, new BigDecimal("0.001").compareTo(refunded.totalRefunded()));
        verify(ledger).recordRefund(eq("invoice-1"), eq(new BigDecimal("0.001")),
                eq(ModePaiement.ESPECES), eq("receipt-ref"), any());
        verify(support).recordRefund("agent-1", new BigDecimal("0.001"));
    }

    private RefundPaymentCommand command(String amount, String key) {
        return new RefundPaymentCommand("invoice-1", "agent-1", ModePaiement.ESPECES,
                new BigDecimal(amount), key, "receipt-ref");
    }
}
