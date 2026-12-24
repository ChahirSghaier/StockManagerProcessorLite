package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class PosSessionValidator {
    private final AgentDailySessionService dailySessionService;
    private final CurrentUserProvider currentUserProvider;

    public boolean isAdmin() {
        return currentUserProvider.hasRole("ADMIN");
    }

    public String requireOpenAgentSessionForInvoice(String agentId, String invoiceSessionId) {
        String activeSessionId = dailySessionService.findOpenSessionId(agentId)
                .orElseThrow(() -> new IllegalStateException(
                        "Validation impossible: aucune session journaliere ouverte. " +
                        "Veuillez d'abord ouvrir votre session du jour."));
        if (invoiceSessionId != null && !invoiceSessionId.equals(activeSessionId)) {
            throw new ConflictException("La facture est rattachee a une autre session de caisse");
        }
        return activeSessionId;
    }

    public void validateCashPaymentAllowed(String agentId, ModePaiement mode) {
        requireAdminOrAgent();
        if (!ModePaiement.ESPECES.equals(mode)) {
            return;
        }

        if (currentUserProvider.hasRole("ADMIN")) {
            return;
        }

        if (currentUserProvider.hasRole("AGENT")) {
            if (!dailySessionService.hasOpenSession(agentId)) {
                throw new IllegalStateException(
                    "Paiement en especes impossible: aucune session journaliere ouverte. " +
                    "Veuillez d'abord ouvrir votre session du jour."
                );
            }
            return;
        }

        throw new AccessDeniedException("Rôle non autorisé pour le paiement");
    }

    // Regle metier: pour une facture de VENTE, l'AGENT doit avoir une session journaliere ouverte
    // pour TOUS les modes de paiement. L'ADMIN est toujours dispense.
    public void validatePaymentAllowed(String agentId) {
        if (currentUserProvider.hasRole("ADMIN")) {
            return;
        }

        if (currentUserProvider.hasRole("AGENT")) {
            if (!dailySessionService.hasOpenSession(agentId)) {
                throw new IllegalStateException(
                    "Paiement impossible: aucune session journaliere ouverte. " +
                    "Veuillez d'abord ouvrir votre session du jour."
                );
            }
            return;
        }
        throw new AccessDeniedException("Rôle non autorisé pour le paiement");
    }

    public void validatePaymentAllowed(String agentId, String invoiceSessionId) {
        if (currentUserProvider.hasRole("ADMIN")) {
            return;
        }

        if (currentUserProvider.hasRole("AGENT")) {
            if (invoiceSessionId == null || invoiceSessionId.isBlank()) {
                throw new ConflictException("La facture Agent doit etre rattachee a une session avant paiement");
            }
            requireOpenAgentSessionForInvoice(agentId, invoiceSessionId);
            return;
        }

        throw new AccessDeniedException("Rôle non autorisé pour le paiement");
    }

    private void requireAdminOrAgent() {
        if (!currentUserProvider.hasRole("ADMIN") && !currentUserProvider.hasRole("AGENT")) {
            throw new AccessDeniedException("Rôle non autorisé pour le paiement");
        }
    }
}
