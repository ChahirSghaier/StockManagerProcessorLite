package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrection;
import ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrectionPort;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.UUID;

@Service
public class CorrectInvoiceFinancialsUseCase {
    private static final int MONEY_SCALE = 3;
    private static final int MAX_REASON_LENGTH = 1000;

    private final InvoiceRepositoryPort invoices;
    private final InvoiceFinancialCorrectionPort corrections;

    public CorrectInvoiceFinancialsUseCase(
            InvoiceRepositoryPort invoices,
            InvoiceFinancialCorrectionPort corrections
    ) {
        this.invoices = invoices;
        this.corrections = corrections;
    }

    @Transactional
    public InvoiceFinancialCorrection execute(CorrectInvoiceFinancialsCommand command) {
        if (command == null || command.invoiceId() == null || command.invoiceId().isBlank()) {
            throw new IllegalArgumentException("Identifiant facture obligatoire");
        }
        String actorId = normalizeRequired(command.actorId(), "Auteur obligatoire");
        String reason = normalizeRequired(command.reason(), "Motif obligatoire");
        if (reason.length() > MAX_REASON_LENGTH) {
            throw new IllegalArgumentException("Le motif ne peut pas depasser 1000 caracteres");
        }
        if (command.correctedAmountDue() == null || command.correctedAmountDue().signum() <= 0) {
            throw new IllegalArgumentException("Le montant corrige doit etre positif");
        }

        Facture invoice = invoices.findById(command.invoiceId())
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + command.invoiceId()));
        if (TypeFacture.PAIEMENT.equals(invoice.getType())
                || (!FactureStatus.VALIDEE.equals(invoice.getStatut())
                    && !FactureStatus.PARTIELLEMENT_PAYEE.equals(invoice.getStatut())
                    && !FactureStatus.PAYEE.equals(invoice.getStatut()))) {
            throw new ConflictException("Seule une facture validee peut etre corrigee");
        }

        BigDecimal amountBefore = normalize(invoice.netAEncaisser());
        BigDecimal amountAfter = normalize(command.correctedAmountDue());
        if (amountAfter.signum() <= 0) {
            throw new IllegalArgumentException("Le montant corrige doit etre positif apres arrondi");
        }
        if (amountBefore.compareTo(amountAfter) == 0) {
            throw new IllegalArgumentException("Le montant corrige doit differer du montant actuel");
        }
        BigDecimal paid = normalize(invoice.totalPaid());
        if (amountAfter.compareTo(paid) < 0) {
            throw new ConflictException("Le montant corrige ne peut pas etre inferieur aux paiements deja enregistres");
        }

        BigDecimal balanceBefore = amountBefore.subtract(paid);
        BigDecimal balanceAfter = amountAfter.subtract(paid);
        return corrections.save(new InvoiceFinancialCorrection(
                UUID.randomUUID().toString(),
                invoice.getId(),
                amountBefore,
                amountAfter,
                paid,
                balanceBefore,
                balanceAfter,
                actorId,
                reason,
                LocalDateTime.now()
        ));
    }

    private static String normalizeRequired(String value, String message) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(message);
        }
        return value.trim();
    }

    private static BigDecimal normalize(BigDecimal amount) {
        return (amount == null ? BigDecimal.ZERO : amount).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
    }
}
