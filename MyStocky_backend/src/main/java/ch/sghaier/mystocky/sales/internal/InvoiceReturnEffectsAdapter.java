package ch.sghaier.mystocky.sales.internal;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.sales.api.InvoiceReturnEffectsPort;
import ch.sghaier.mystocky.services.CompanyConfigService;
import ch.sghaier.mystocky.services.NotificationService;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import java.math.BigDecimal;
import org.springframework.stereotype.Component;

@Component
public class InvoiceReturnEffectsAdapter implements InvoiceReturnEffectsPort {
    private final AgentDailySessionService sessions;
    private final NotificationService notifications;
    private final CompanyConfigService companyConfig;

    public InvoiceReturnEffectsAdapter(AgentDailySessionService sessions,
                                       NotificationService notifications,
                                       CompanyConfigService companyConfig) {
        this.sessions = sessions;
        this.notifications = notifications;
        this.companyConfig = companyConfig;
    }

    @Override
    public void created(Facture invoice, String actorId, BigDecimal quantity, String unit,
                        BigDecimal creditAmount, String creditNumber) {
        sessions.recordReturn(actorId);
        notifications.createFactureReturnedAlert(actorId, invoice.getNumeroFacture(),
                "Retour de stock enregistre: " + quantity.toPlainString() + " " + unit + ".");
        if (creditAmount != null && creditAmount.compareTo(BigDecimal.ZERO) > 0) {
            String suffix = creditNumber == null || creditNumber.isBlank() ? "" : " [" + creditNumber + "]";
            notifications.createFactureReturnedAlert(actorId, invoice.getNumeroFacture(),
                    "Avoir genere: " + creditAmount.toPlainString() + " " + companyConfig.getCurrency() + suffix + ".");
        }
    }

    @Override
    public void cancelled(Facture invoice, String actorId, BigDecimal quantity, String unit, String reason) {
        String message = "Annulation retour: " + quantity.toPlainString() + " " + unit + ".";
        if (reason != null && !reason.isBlank()) {
            message += " Motif: " + reason.trim();
        }
        notifications.createFactureReturnedAlert(actorId, invoice.getNumeroFacture(), message);
    }
}
