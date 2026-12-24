package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

@Component
@RequiredArgsConstructor
public class InvoiceWorkflowSupport {

    private static final int POS_MONEY_SCALE = 3;

    private final FactureDigitalSignatureService factureDigitalSignatureService;

    public void refreshEInvoiceSignature(Facture facture, String userId, String context) {
        factureDigitalSignatureService.refreshSignature(facture, userId, context);
    }

    public void refreshFactureNature(Facture facture) {
        if (facture == null) {
            return;
        }
        facture.setNature(FactureNatureRules.resolve(facture.getType(), facture.getLignes()));
    }

    public FactureStatus resolveStatusAfterTotalsRecomputed(Facture facture) {
        BigDecimal montantPaye = safeAmount(facture != null ? facture.getMontantPaye() : null);
        BigDecimal montantTtc = safeAmount(facture != null ? facture.getMontantTTC() : null);

        if (montantPaye.compareTo(BigDecimal.ZERO) <= 0) {
            return FactureStatus.VALIDEE;
        }

        if (montantPaye.compareTo(montantTtc) >= 0) {
            return FactureStatus.PAYEE;
        }

        return FactureStatus.PARTIELLEMENT_PAYEE;
    }

    public BigDecimal normalizePaymentAmount(BigDecimal amount) {
        if (amount == null) {
            return BigDecimal.ZERO.setScale(POS_MONEY_SCALE, RoundingMode.HALF_UP);
        }
        return amount.setScale(POS_MONEY_SCALE, RoundingMode.HALF_UP);
    }

    public BigDecimal normalizeTaxRate(BigDecimal rate) {
        if (rate == null || rate.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO;
        }
        if (rate.compareTo(BigDecimal.ONE) > 0) {
            return rate.divide(new BigDecimal("100"), 6, RoundingMode.HALF_UP);
        }
        return rate;
    }

    public BigDecimal safeAmount(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    public BigDecimal computeSousTotal(BigDecimal prixUnitaire, BigDecimal quantite) {
        BigDecimal safeUnitPrice = safeAmount(prixUnitaire);
        BigDecimal safeQty = quantite == null ? BigDecimal.ZERO : quantite;
        return safeUnitPrice.multiply(safeQty);
    }

    public String sanitizeFileName(String fileName) {
        if (!hasText(fileName)) {
            return null;
        }

        String normalized = fileName.trim()
                .replace("\\", "_")
                .replace("/", "_")
                .replace(":", "_")
                .replace("\"", "_")
                .replace("*", "_")
                .replace("?", "_")
                .replace("<", "_")
                .replace(">", "_")
                .replace("|", "_")
                .replace(";", "_")
                .replace("=", "_")
                .replace("\r", "_")
                .replace("\n", "_");

        if (normalized.length() > 160) {
            normalized = normalized.substring(normalized.length() - 160);
        }

        return normalized;
    }

    public boolean sameLocation(String left, String right) {
        return Objects.equals(trimToNull(left), trimToNull(right));
    }

    public String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public boolean hasText(String value) {
        return value != null && !value.trim().isEmpty();
    }
}
