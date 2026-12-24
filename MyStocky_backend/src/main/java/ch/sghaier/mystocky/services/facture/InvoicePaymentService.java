package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaPaymentLedgerRepository;
import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.PaiementFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.RemboursementFacture;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.services.CompanyConfigService;
import ch.sghaier.mystocky.services.NotificationService;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import ch.sghaier.mystocky.services.pos.PosSessionValidator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class InvoicePaymentService {

    private final InvoiceWriteService invoiceWriteService;
    private final FactureProcessorFactory processorFactory;
    private final FactureTotalsService factureTotalsService;
    private final FactureTaxService factureTaxService;
    private final NotificationService notificationService;
    private final PaiementValidationPolicy paiementValidationPolicy;
    private final FacturePurchaseProductService facturePurchaseProductService;
    private final InvoiceWorkflowSupport invoiceWorkflowSupport;
    private final PosSessionValidator posSessionValidator;
    private final AgentDailySessionService dailySessionService;
    private final IdempotencyService idempotencyService;
    private final JpaPaymentLedgerRepository paymentLedgerRepository;
    private final JpaInvoiceRepository jpaInvoiceRepository;
    private final JpaInvoiceLineRepository jpaInvoiceLineRepository;
    private final JpaInvoicePaymentRepository jpaInvoicePaymentRepository;
    private final JpaInvoiceReturnRepository jpaInvoiceReturnRepository;
    private final InvoiceMapper invoiceMapper;
    private final CompanyConfigService companyConfigService;

    private Facture loadFacture(String factureId) {
        var inv = jpaInvoiceRepository.findById(factureId)
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + factureId));
        var lines = jpaInvoiceLineRepository.findByInvoice_Id(factureId);
        var payments = jpaInvoicePaymentRepository.findByInvoice_Id(factureId);
        var returns = jpaInvoiceReturnRepository.findByInvoice_Id(factureId);
        Facture f = invoiceMapper.toFacture(inv, lines, payments, returns);
        
        var ledgers = paymentLedgerRepository.findByInvoice_IdOrderByCreatedAtAsc(factureId);
        if (ledgers != null && !ledgers.isEmpty()) {
            var refunds = ledgers.stream()
                    .filter(l -> "REFUND".equals(l.getOperationType()))
                    .map(l -> RemboursementFacture.builder()
                            .modePaiement(ch.sghaier.mystocky.entities.facture.ModePaiement.valueOf(l.getMethod()))
                            .montant(l.resolvedAmount().negate())
                            .dateRemboursement(l.getCreatedAt())
                            .reference(l.getExternalRef())
                            .build())
                    .collect(java.util.stream.Collectors.toList());
            f.setHistoriqueRemboursements(refunds);
        }
        
        return f;
    }

    private void assertPaymentTypeAllowed(Facture facture) {
        if (facture == null) {
            return;
        }

        if (FactureStatus.ANNULEE.equals(facture.getStatut())) {
            throw new ConflictException("Facture annulee: paiement impossible");
        }

        if (TypeFacture.PAIEMENT.equals(facture.getType())) {
            throw new ConflictException("Une facture de type PAIEMENT ne peut pas etre reglee via cet endpoint");
        }
    }

    private void assertMontantTtcPayable(Facture facture) {
        if (facture.netAEncaisser().compareTo(BigDecimal.ZERO) <= 0) {
            throw new ConflictException("Montant net a encaisser invalide, paiement impossible");
        }
    }

    private void requireValidatedForPayment(Facture facture) {
        if (FactureStatus.EN_ATTENTE.equals(facture.getStatut())) {
            throw new ConflictException("La facture doit etre validee avant paiement");
        }
        if (FactureStatus.ANNULEE.equals(facture.getStatut())) {
            throw new ConflictException("Facture annulee: paiement impossible");
        }
    }

    private void prepareInvoiceForPayment(Facture facture, String userId) {
        if (FactureStatus.EN_ATTENTE.equals(facture.getStatut())) {
            if (!TypeFacture.VENTE.equals(facture.getType()) || !posSessionValidator.isAdmin()) {
                throw new ConflictException("La facture doit etre validee avant paiement");
            }

            factureTaxService.prepareForPersistedFacture(facture);
            factureTotalsService.refreshPersistentTotals(facture);
            invoiceWorkflowSupport.refreshFactureNature(facture);
            processorFactory.getProcessor(TypeFacture.VENTE).validateBeforePayment(facture, userId);
        }
        requireValidatedForPayment(facture);
    }

    private void applySaleStockAfterFirstPayment(Facture facture, String userId, boolean firstPayment) {
        if (!firstPayment || !TypeFacture.VENTE.equals(facture.getType())
                || facture.isStockExitProcessed()
                || facture.getLignes() == null || facture.getLignes().isEmpty()) {
            return;
        }
        processorFactory.getProcessor(TypeFacture.VENTE).applyStockAfterFirstPayment(facture, userId);
    }

    private void notifyFacturePayment(
            Facture facture,
            String userId,
            BigDecimal paymentAmount,
            BigDecimal remainingAfterPayment
    ) {
        if (facture == null) {
            return;
        }

        String amountLabel = paymentAmount != null ? paymentAmount.toPlainString() : "0";
        String remainingLabel = remainingAfterPayment != null ? remainingAfterPayment.toPlainString() : "0";

        String message;
        if (FactureStatus.PAYEE.equals(facture.getStatut())) {
            message = "Paiement final enregistre (" + amountLabel + " " + companyConfigService.getCurrency() + "). Facture soldee.";
        } else {
            message = "Paiement partiel enregistre (" + amountLabel + " " + companyConfigService.getCurrency() + "). Reste a payer: "
                    + remainingLabel + " " + companyConfigService.getCurrency() + ".";
        }

        notificationService.createFacturePaidAlert(userId, facture.getNumeroFacture(), message);
    }
}
