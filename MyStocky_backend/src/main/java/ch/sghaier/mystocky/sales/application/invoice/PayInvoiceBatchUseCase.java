package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PayInvoiceBatchUseCase {
    private final PayInvoiceUseCase payments;

    public PayInvoiceBatchUseCase(PayInvoiceUseCase payments) {
        this.payments = payments;
    }

    @Transactional
    public Facture execute(PayInvoiceBatchCommand command) {
        return payments.executeBatch(command);
    }
}
