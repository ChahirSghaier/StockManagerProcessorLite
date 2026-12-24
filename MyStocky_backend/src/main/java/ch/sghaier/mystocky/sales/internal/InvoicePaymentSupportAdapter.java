package ch.sghaier.mystocky.sales.internal;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.sales.api.InvoicePaymentSupportPort;
import ch.sghaier.mystocky.services.CompanyConfigService;
import ch.sghaier.mystocky.services.NotificationService;
import ch.sghaier.mystocky.services.facture.FactureProcessorFactory;
import ch.sghaier.mystocky.services.facture.FactureTaxService;
import ch.sghaier.mystocky.services.facture.FactureTotalsService;
import ch.sghaier.mystocky.services.facture.InvoiceWorkflowSupport;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import ch.sghaier.mystocky.services.pos.PosSessionValidator;
import java.math.BigDecimal;
import org.springframework.stereotype.Component;

@Component
public class InvoicePaymentSupportAdapter implements InvoicePaymentSupportPort {
    private final FactureTaxService taxes;
    private final FactureTotalsService totals;
    private final FactureProcessorFactory processors;
    private final PosSessionValidator sessions;
    private final InvoiceWorkflowSupport workflow;
    private final AgentDailySessionService dailySessions;
    private final NotificationService notifications;
    private final CompanyConfigService company;

    public InvoicePaymentSupportAdapter(FactureTaxService taxes, FactureTotalsService totals,
                                        FactureProcessorFactory processors, PosSessionValidator sessions,
                                        InvoiceWorkflowSupport workflow, AgentDailySessionService dailySessions,
                                        NotificationService notifications, CompanyConfigService company) {
        this.taxes = taxes;
        this.totals = totals;
        this.processors = processors;
        this.sessions = sessions;
        this.workflow = workflow;
        this.dailySessions = dailySessions;
        this.notifications = notifications;
        this.company = company;
    }

    @Override public boolean isAdmin() { return sessions.isAdmin(); }

    @Override
    public void preparePendingSaleForAdminPayment(Facture invoice, String actorId) {
        taxes.prepareForPersistedFacture(invoice);
        totals.refreshPersistentTotals(invoice);
        workflow.refreshFactureNature(invoice);
        processors.getProcessor(TypeFacture.VENTE).validateBeforePayment(invoice, actorId);
    }

    @Override public void refreshNature(Facture invoice) { workflow.refreshFactureNature(invoice); }

    @Override
    public void validateSalePaymentSession(String actorId, String invoiceSessionId) {
        sessions.validatePaymentAllowed(actorId, invoiceSessionId);
    }

    @Override public BigDecimal normalizeAmount(BigDecimal amount) { return workflow.normalizePaymentAmount(amount); }
    @Override public String currencyCode() { return company.getCurrency(); }

    @Override
    public void applyFirstSaleStock(Facture invoice, String actorId) {
        processors.getProcessor(TypeFacture.VENTE).applyStockAfterFirstPayment(invoice, actorId);
    }

    @Override public void recordSalePayment(String actorId, BigDecimal amount) {
        dailySessions.recordPayment(actorId, amount);
    }

    @Override public void recordRefund(String actorId, BigDecimal amount) {
        dailySessions.recordRefund(actorId, amount);
    }

    @Override
    public void notifyPayment(Facture invoice, String actorId, BigDecimal amount, BigDecimal remaining) {
        String currency = company.getCurrency();
        String amountLabel = amount != null ? amount.toPlainString() : "0";
        String remainingLabel = remaining != null ? remaining.toPlainString() : "0";
        String message = ch.sghaier.mystocky.entities.facture.FactureStatus.PAYEE.equals(invoice.getStatut())
                ? "Paiement final enregistre (" + amountLabel + " " + currency + "). Facture soldee."
                : "Paiement partiel enregistre (" + amountLabel + " " + currency + "). Reste a payer: "
                        + remainingLabel + " " + currency + ".";
        notifications.createFacturePaidAlert(actorId, invoice.getNumeroFacture(), message);
    }
}
