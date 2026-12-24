package ch.sghaier.mystocky.entities.facture;

import java.math.BigDecimal;

public enum PaymentStatus {
    UNPAID,
    PARTIALLY_PAID,
    PAID,
    CANCELLED,
    UNKNOWN;

    public static PaymentStatus resolvePaymentStatus(Facture facture) {
        if (facture == null) {
            return UNKNOWN;
        }

        if (FactureStatus.ANNULEE.equals(facture.getStatut())) {
            return CANCELLED;
        }

        BigDecimal paid = facture.getMontantPaye() != null ? facture.getMontantPaye() : BigDecimal.ZERO;
        BigDecimal total = facture.getMontantTTC() != null ? facture.getMontantTTC() : BigDecimal.ZERO;

        if (paid.compareTo(BigDecimal.ZERO) == 0) {
            return UNPAID;
        }

        if (paid.compareTo(total) >= 0) {
            return PAID;
        }

        return PARTIALLY_PAID;
    }
}
