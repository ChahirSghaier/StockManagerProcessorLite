package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.dto.facture.PaiementFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.Set;

@Component
public class PaiementValidationPolicy {

    private static final Set<ModePaiement> MODES_REQUIRING_REFERENCE =
            EnumSet.of(ModePaiement.CHEQUE, ModePaiement.VIREMENT);

    public void validateForInvoice(Facture facture, PaiementFactureRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Demande de paiement obligatoire");
        }

        assertModePresent(request.getModePaiement());
        assertAmountPositive(request.getMontant());
        assertReferenceByMode(request.getModePaiement(), request.getReference());
        assertDateEcheanceCoherent(facture, request.getDateEcheance());
    }

    private void assertModePresent(ModePaiement modePaiement) {
        if (modePaiement == null) {
            throw new IllegalArgumentException("Mode paiement obligatoire");
        }
    }

    private void assertAmountPositive(BigDecimal montant) {
        if (montant == null || montant.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Montant de paiement invalide");
        }
    }

    private void assertReferenceByMode(ModePaiement modePaiement, String reference) {
        if (requiresReference(modePaiement) && normalizeReference(reference) == null) {
            throw new IllegalArgumentException("Reference obligatoire pour mode paiement CHEQUE/VIREMENT");
        }
    }

    private void assertDateEcheanceCoherent(Facture facture, LocalDate dateEcheance) {
        if (dateEcheance == null) {
            return;
        }

        if (facture != null && facture.getDateEmission() != null
                && dateEcheance.isBefore(facture.getDateEmission())) {
            throw new IllegalArgumentException("Date echeance invalide: elle doit etre >= date emission");
        }
    }

    private boolean requiresReference(ModePaiement modePaiement) {
        return modePaiement != null && MODES_REQUIRING_REFERENCE.contains(modePaiement);
    }

    private String normalizeReference(String reference) {
        if (reference == null) {
            return null;
        }
        String normalized = reference.trim();
        return normalized.isEmpty() ? null : normalized;
    }
}
