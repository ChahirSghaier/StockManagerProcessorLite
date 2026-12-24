package ch.sghaier.mystocky.explain;

import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.PricingAuditLogJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaPricingAuditLogRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class InvoiceExplainProvider implements ExplainProvider {

    private final JpaInvoiceRepository invoiceRepo;
    private final JpaPricingAuditLogRepository pricingAuditLogRepo;

    @Override
    public boolean supports(EntityType entityType) {
        return entityType == EntityType.INVOICE;
    }

    @Override
    public ExplainContext explain(String entityId) {
        Optional<InvoiceJpa> opt = invoiceRepo.findById(entityId);
        if (opt.isEmpty()) {
            return ExplainContext.builder()
                    .summary("Invoice not found: " + entityId)
                    .confidence(ConfidenceLevel.LOW)
                    .build();
        }

        InvoiceJpa invoice = opt.get();
        List<ExplanationItem> reasons = new ArrayList<>();
        List<String> events = new ArrayList<>();

        reasons.add(ExplanationItem.builder()
                .domain("INVOICE")
                .message(String.format("Facture %s : %s, montant TTC=%.2f, statut=%s",
                        invoice.getNumeroFacture(), invoice.getType(),
                        invoice.getMontantTtc() != null ? invoice.getMontantTtc() : 0.0,
                        invoice.getStatut()))
                .source("Invoice#" + entityId)
                .impact(ImpactLevel.MEDIUM)
                .build());

        List<PricingAuditLogJpa> auditLogs = pricingAuditLogRepo
                .findByInvoiceIdOrderByComputedAt(entityId);
        long divergentCount = auditLogs.stream()
                .filter(l -> Boolean.TRUE.equals(l.getDivergent()))
                .count();
        if (divergentCount > 0) {
            reasons.add(ExplanationItem.builder()
                    .domain("PRICING")
                    .message(divergentCount + " ligne(s) avec Ã©cart de prix sur "
                            + auditLogs.size() + " ligne(s) auditÃ©es")
                    .source("PricingAnalytics")
                    .impact(ImpactLevel.HIGH)
                    .build());
        }

        double totalDrift = auditLogs.stream()
                .filter(l -> Boolean.TRUE.equals(l.getDivergent()))
                .mapToDouble(l -> l.getDriftAmount() != null ? Math.abs(l.getDriftAmount()) : 0.0)
                .sum();
        if (totalDrift > 0.01) {
            reasons.add(ExplanationItem.builder()
                    .domain("PRICING")
                    .message("Ã‰cart total: " + String.format("%.3f", totalDrift))
                    .source("PricingAnalytics")
                    .impact(ImpactLevel.MEDIUM)
                    .build());
        }

        if (invoice.getDateEmission() != null) {
            events.add("Ã‰mise le: " + invoice.getDateEmission());
        }
        if (invoice.getDatePaiement() != null) {
            events.add("PayÃ©e le: " + invoice.getDatePaiement());
        }
        events.add("Type: " + invoice.getType() + ", Nature: " + invoice.getNature());

        String summary = String.format(
                "Facture %s : %s, %.2f TTC, %d lignes auditÃ©es",
                invoice.getNumeroFacture() != null ? invoice.getNumeroFacture() : entityId,
                invoice.getStatut(),
                invoice.getMontantTtc() != null ? invoice.getMontantTtc() : 0.0,
                auditLogs.size());

        return ExplainContext.builder()
                .reasons(reasons)
                .relatedEvents(events)
                .confidence(ConfidenceLevel.HIGH)
                .summary(summary)
                .build();
    }
}
