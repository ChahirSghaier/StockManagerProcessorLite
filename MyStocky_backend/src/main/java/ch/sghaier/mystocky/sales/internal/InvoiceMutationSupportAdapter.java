package ch.sghaier.mystocky.sales.internal;

import ch.sghaier.mystocky.domain.invoice.integration.stock.InvoiceStockPort;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.sales.api.InvoiceMutationSupportPort;
import ch.sghaier.mystocky.services.facture.FactureNumberingService;
import ch.sghaier.mystocky.services.facture.FactureProcessorFactory;
import ch.sghaier.mystocky.services.facture.FactureTaxService;
import ch.sghaier.mystocky.services.facture.FactureTotalsService;
import ch.sghaier.mystocky.services.facture.InvoiceLineUnitEnrichmentService;
import ch.sghaier.mystocky.services.facture.InvoiceSupplierResolver;
import ch.sghaier.mystocky.services.facture.InvoiceWorkflowSupport;
import ch.sghaier.mystocky.services.facture.InvoiceCustomerResolver;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Component;
import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;

@Component
public class InvoiceMutationSupportAdapter implements InvoiceMutationSupportPort {
    private final FactureNumberingService numbering;
    private final InvoiceLineUnitEnrichmentService lineEnrichment;
    private final InvoiceSupplierResolver suppliers;
    private final AgentDailySessionService sessions;
    private final FactureTaxService taxes;
    private final FactureTotalsService totals;
    private final FactureProcessorFactory processors;
    private final InvoiceStockPort stock;
    private final InvoiceWorkflowSupport workflow;
    private final MessageSource messages;
    private final InvoiceCustomerResolver customerResolver;

    public InvoiceMutationSupportAdapter(FactureNumberingService numbering,
                                         InvoiceLineUnitEnrichmentService lineEnrichment,
                                         InvoiceSupplierResolver suppliers,
                                         AgentDailySessionService sessions,
                                         FactureTaxService taxes,
                                         FactureTotalsService totals,
                                         FactureProcessorFactory processors,
                                         InvoiceStockPort stock,
                                         InvoiceWorkflowSupport workflow,
                                         MessageSource messages,
                                         InvoiceCustomerResolver customerResolver) {
        this.numbering = numbering;
        this.lineEnrichment = lineEnrichment;
        this.suppliers = suppliers;
        this.sessions = sessions;
        this.taxes = taxes;
        this.totals = totals;
        this.processors = processors;
        this.stock = stock;
        this.workflow = workflow;
        this.messages = messages;
        this.customerResolver = customerResolver;
    }

    @Override
    public String resolveNumberForCreate(TypeFacture type, LocalDate date, String requestedNumber) {
        return numbering.resolveNumeroFactureForCreate(type, date, requestedNumber);
    }

    @Override
    public String resolveNumberForUpdate(Facture current, TypeFacture type, LocalDate date, String requestedNumber) {
        return numbering.resolveNumeroFactureForUpdate(current, type, date, requestedNumber);
    }

    @Override public void enrichLines(List<LigneFacture> lines) { lineEnrichment.enrichLines(lines); }
    @Override public void enrichLines(List<LigneFacture> lines, String invoiceCurrency) {
        lineEnrichment.enrichLines(lines, invoiceCurrency);
    }

    @Override
    public void resolveSupplier(Facture invoice, String supplierId) {
        if (TypeFacture.ACHAT.equals(invoice.getType())) {
            InvoiceSupplierResolver.ResolvedSupplier resolved = suppliers.resolveActive(supplierId);
            invoice.setFournisseurId(resolved.id());
            invoice.setFournisseur(resolved.name());
        } else {
            invoice.setFournisseurId(null);
            invoice.setFournisseur(null);
        }
    }

    @Override
    public void resolveCustomer(Facture invoice) {
        customerResolver.resolve(invoice);
    }

    @Override
    public void resolveSession(Facture invoice, String actorId, boolean pending, boolean admin) {
        if (!TypeFacture.VENTE.equals(invoice.getType()) || admin) return;
        var openSessionId = sessions.findOpenSessionId(actorId);
        if (openSessionId.isEmpty() && pending) return;
        if (openSessionId.isEmpty()) {
            throw new IllegalStateException("Aucune session journaliere ouverte. Veuillez d'abord ouvrir votre session du jour.");
        }
        invoice.setSessionId(openSessionId.get());
    }

    @Override
    public void prepareValidationSession(Facture invoice, String actorId, boolean admin) {
        if (admin || !TypeFacture.VENTE.equals(invoice.getType())) return;
        String activeSessionId = sessions.findOpenSessionId(actorId)
                .orElseThrow(() -> new IllegalStateException(missingValidationSessionError()));
        if (invoice.getSessionId() != null && !invoice.getSessionId().equals(activeSessionId)) {
            throw new ConflictException("La facture est rattachee a une autre session de caisse");
        }
        invoice.setSessionId(activeSessionId);
    }

    @Override
    public String pendingValidationError() {
        return messages.getMessage("invoice.pending_only", null, "invoice.pending_only", LocaleContextHolder.getLocale());
    }

    @Override
    public String missingValidationSessionError() {
        return messages.getMessage("invoice.no_active_session", null, "invoice.no_active_session", LocaleContextHolder.getLocale());
    }

    @Override
    public String alreadyCancelledInvoiceError() {
        return messages.getMessage("invoice.cancelled", null, "invoice.cancelled", LocaleContextHolder.getLocale());
    }

    @Override
    public void prepareRequest(Facture invoice, BigDecimal amountHt, BigDecimal tax, BigDecimal amountTtc) {
        taxes.prepareForRequest(invoice, null);
        totals.applyPersistentTotalsFromRequest(invoice, amountHt, tax, amountTtc);
    }

    @Override
    public void prepareExisting(Facture invoice) {
        taxes.prepareForPersistedFacture(invoice);
        totals.refreshPersistentTotals(invoice);
        workflow.refreshFactureNature(invoice);
    }

    @Override
    public void validateSaleBeforePayment(Facture invoice, String actorId) {
        processors.getProcessor(invoice.getType()).validateBeforePayment(invoice, actorId);
    }

    @Override
    public void processPurchaseStock(Facture invoice, String actorId) {
        stock.applyInvoiceStockSync(null, stock.snapshot(invoice), actorId);
        invoice.marquerCommeValidee(actorId);
    }

    @Override
    public void applyCancellationStockSync(Facture invoice, String actorId) {
        stock.applyCancellationStockSync(invoice, actorId);
    }

    @Override
    public void recordSaleIfNeeded(Facture invoice, String actorId) {
        if (invoice == null || !TypeFacture.VENTE.equals(invoice.getType())
                || ch.sghaier.mystocky.entities.facture.FactureStatus.EN_ATTENTE.equals(invoice.getStatut())) return;
        sessions.recordSale(actorId, workflow.safeAmount(invoice.getMontantTTC()));
    }

    @Override public void refreshNature(Facture invoice) { workflow.refreshFactureNature(invoice); }
}
