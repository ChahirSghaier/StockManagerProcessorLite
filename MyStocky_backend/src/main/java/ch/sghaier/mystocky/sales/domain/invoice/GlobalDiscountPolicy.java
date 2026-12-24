package ch.sghaier.mystocky.sales.domain.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.exception.ConflictException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;

public class GlobalDiscountPolicy {
    public void apply(Facture invoice, BigDecimal requestedDiscount) {
        if (invoice == null || requestedDiscount == null) {
            throw new IllegalArgumentException("Facture et remise globale obligatoires");
        }
        if (requestedDiscount.signum() < 0) {
            throw new IllegalArgumentException("La remise globale doit etre positive ou nulle");
        }
        InvoiceMutationPolicy.assertEditable(invoice);
        if (!FactureStatus.EN_ATTENTE.equals(invoice.getStatut())) {
            throw new ConflictException("La remise globale est autorisee uniquement sur une facture brouillon");
        }
        BigDecimal discount = requestedDiscount.setScale(3, RoundingMode.HALF_UP);
        BigDecimal grossTtc = invoice.getMontantTTC() == null ? BigDecimal.ZERO : invoice.getMontantTTC();
        if (discount.compareTo(grossTtc) >= 0 && discount.signum() > 0) {
            throw new IllegalArgumentException("La remise doit etre inferieure au TTC brut");
        }

        invoice.setRemiseGlobale(discount);
        invoice.setDateModification(LocalDateTime.now());
    }
}
