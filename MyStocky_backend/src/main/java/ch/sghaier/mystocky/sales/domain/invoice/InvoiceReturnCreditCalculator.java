package ch.sghaier.mystocky.sales.domain.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.RetourFacture;
import java.math.BigDecimal;
import java.math.RoundingMode;

public final class InvoiceReturnCreditCalculator {
    private InvoiceReturnCreditCalculator() {
    }

    public static BigDecimal incrementalCredit(Facture invoice, BigDecimal incomingReturnTtc) {
        BigDecimal returnedTtc = safe(incomingReturnTtc);
        BigDecimal alreadyCredited = BigDecimal.ZERO;
        if (invoice.getHistoriqueRetours() != null) {
            for (RetourFacture returned : invoice.getHistoriqueRetours()) {
                if (returned == null || Boolean.FALSE.equals(returned.getActif())) continue;
                returnedTtc = returnedTtc.add(safe(returned.getMontantTtcRetour()));
                alreadyCredited = alreadyCredited.add(safe(returned.getMontantAvoir()));
            }
        }
        BigDecimal remainingTtc = safe(invoice.getMontantTTC()).subtract(returnedTtc).max(BigDecimal.ZERO);
        return safe(invoice.getMontantPaye())
                .subtract(remainingTtc)
                .subtract(alreadyCredited)
                .max(BigDecimal.ZERO)
                .setScale(3, RoundingMode.HALF_UP);
    }

    private static BigDecimal safe(BigDecimal amount) {
        return amount == null ? BigDecimal.ZERO : amount;
    }
}
