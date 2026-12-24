package ch.sghaier.mystocky.sales.internal.jpa;

import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.PaymentLedgerJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaPaymentLedgerRepository;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class JpaInvoicePaymentLedgerAdapterTest {
    @Mock private JpaInvoiceRepository invoices;
    @Mock private JpaPaymentLedgerRepository ledger;

    @Test
    void storesExactAmountsForPaymentsAndRefundsAndReadsExactRefundSnapshots() {
        InvoiceJpa invoice = new InvoiceJpa();
        invoice.setId("invoice-ledger-precision");
        when(invoices.getReferenceById(invoice.getId())).thenReturn(invoice);
        BigDecimal amount = new BigDecimal("9007199254740993.001");
        JpaInvoicePaymentLedgerAdapter adapter = new JpaInvoicePaymentLedgerAdapter(invoices, ledger);

        adapter.recordPayment(invoice.getId(), amount, ModePaiement.ESPECES, FactureStatus.PAYEE,
                "payment-ref", LocalDateTime.now());
        ArgumentCaptor<PaymentLedgerJpa> payment = ArgumentCaptor.forClass(PaymentLedgerJpa.class);
        verify(ledger).save(payment.capture());
        assertEquals(amount.toPlainString(), payment.getValue().getAmountExact());

        adapter.recordRefund(invoice.getId(), amount, ModePaiement.ESPECES, "refund-ref", LocalDateTime.now());
        ArgumentCaptor<PaymentLedgerJpa> refund = ArgumentCaptor.forClass(PaymentLedgerJpa.class);
        verify(ledger, org.mockito.Mockito.times(2)).save(refund.capture());
        assertEquals(amount.negate().toPlainString(), refund.getAllValues().get(1).getAmountExact());

        PaymentLedgerJpa historicalRefund = new PaymentLedgerJpa();
        historicalRefund.setAmount(new BigDecimal("-9007199254740992.000"));
        historicalRefund.setAmountExact(amount.negate().toPlainString());
        historicalRefund.setMethod(ModePaiement.ESPECES.name());
        historicalRefund.setCreatedAt(LocalDateTime.now());
        when(ledger.findByInvoice_IdAndOperationTypeOrderByCreatedAtAsc(invoice.getId(), "REFUND"))
                .thenReturn(List.of(historicalRefund));

        assertEquals(0, amount.compareTo(adapter.findRefunds(invoice.getId()).get(0).getMontant()));
    }
}
