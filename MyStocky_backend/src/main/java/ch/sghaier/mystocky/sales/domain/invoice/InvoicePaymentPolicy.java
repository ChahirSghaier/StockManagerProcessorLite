package ch.sghaier.mystocky.sales.domain.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.Set;

public class InvoicePaymentPolicy {
    private static final Set<ModePaiement> MODES_REQUIRING_REFERENCE =
            EnumSet.of(ModePaiement.CHEQUE, ModePaiement.VIREMENT);

    public void assertPendingCanBePrepared(Facture invoice, boolean admin) {
        if (FactureStatus.EN_ATTENTE.equals(invoice.getStatut())
                && (!TypeFacture.VENTE.equals(invoice.getType()) || !admin)) {
            throw new ConflictException("La facture doit etre validee avant paiement");
        }
    }

    public void assertPayable(Facture invoice) {
        if (FactureStatus.EN_ATTENTE.equals(invoice.getStatut())) {
            throw new ConflictException("La facture doit etre validee avant paiement");
        }
        if (FactureStatus.ANNULEE.equals(invoice.getStatut())) {
            throw new ConflictException("Facture annulee: paiement impossible");
        }
        if (TypeFacture.PAIEMENT.equals(invoice.getType())) {
            throw new ConflictException("Une facture de type PAIEMENT ne peut pas etre reglee via cet endpoint");
        }
        if (invoice.netAEncaisser().compareTo(BigDecimal.ZERO) <= 0) {
            throw new ConflictException("Montant net a encaisser invalide, paiement impossible");
        }
    }

    public void validateRequest(Facture invoice, ModePaiement mode, BigDecimal amount,
                                String reference, LocalDate dueDate) {
        if (mode == null) {
            throw new IllegalArgumentException("Mode paiement obligatoire");
        }
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Montant de paiement invalide");
        }
        if (MODES_REQUIRING_REFERENCE.contains(mode) && (reference == null || reference.trim().isEmpty())) {
            throw new IllegalArgumentException("Reference obligatoire pour mode paiement CHEQUE/VIREMENT");
        }
        if (dueDate != null && invoice.getDateEmission() != null && dueDate.isBefore(invoice.getDateEmission())) {
            throw new IllegalArgumentException("Date echeance invalide: elle doit etre >= date emission");
        }
    }

    public boolean isFirstPayment(Facture invoice) {
        return !invoice.hasPaiements()
                && (invoice.getMontantPaye() == null || invoice.getMontantPaye().signum() <= 0);
    }

    public boolean shouldApplyFirstSaleStock(Facture invoice, boolean firstPayment) {
        return firstPayment
                && TypeFacture.VENTE.equals(invoice.getType())
                && !invoice.isStockExitProcessed()
                && invoice.getLignes() != null
                && !invoice.getLignes().isEmpty();
    }

    public void assertWithinRemaining(BigDecimal amount, BigDecimal remaining, String currencyCode) {
        if (remaining.compareTo(BigDecimal.ZERO) <= 0) {
            throw new ConflictException("Facture deja soldee");
        }
        if (amount.compareTo(remaining) > 0) {
            throw new ConflictException("Le montant paye depasse le reste a payer ("
                    + remaining.toPlainString() + " " + currencyCode + ")");
        }
    }
}
