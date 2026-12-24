package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.crm.CrmRecommendationDTO;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Optional;

@Service
@RequiredArgsConstructor
public class CustomerRecommendationEngine {

    private final CompanyConfigService companyConfigService;

    public record CustomerKpiData(
            Long customerId,
            String customerName,
            double revenueTtc,
            long invoiceCount,
            double averageTicket,
            long daysSinceLastPurchase,
            String abcClass,
            double paymentRate
    ) {}

    public Optional<CrmRecommendationDTO> evaluate(CustomerKpiData data) {
        if (data == null || data.customerId == null) return Optional.empty();

        if (ruleClientPerdu(data)) return Optional.of(build(data, "CLIENT_PERDU", 100));
        if (ruleRelancerClient(data)) return Optional.of(build(data, "RELANCER_CLIENT", 80));
        if (ruleOffreFidelite(data)) return Optional.of(build(data, "OFFRE_FIDELITE", 60));
        if (ruleClientVip(data)) return Optional.of(build(data, "CLIENT_VIP", 50));
        if (ruleClientEnCroissance(data)) return Optional.of(build(data, "CLIENT_EN_CROISSANCE", 40));
        if (ruleClientFidele(data)) return Optional.of(build(data, "CLIENT_FIDELE", 20));

        return Optional.empty();
    }

    boolean ruleClientPerdu(CustomerKpiData d) {
        return d.daysSinceLastPurchase > 90;
    }

    boolean ruleRelancerClient(CustomerKpiData d) {
        return d.daysSinceLastPurchase > 60 && d.daysSinceLastPurchase <= 90;
    }

    boolean ruleOffreFidelite(CustomerKpiData d) {
        return d.daysSinceLastPurchase <= 60
                && d.averageTicket >= 50
                && d.invoiceCount >= 3
                && d.paymentRate >= 80;
    }

    boolean ruleClientVip(CustomerKpiData d) {
        return "A".equals(d.abcClass)
                && d.averageTicket >= 100
                && d.invoiceCount >= 5
                && d.daysSinceLastPurchase <= 30;
    }

    boolean ruleClientEnCroissance(CustomerKpiData d) {
        return d.daysSinceLastPurchase <= 60
                && d.invoiceCount >= 2
                && d.averageTicket >= 30;
    }

    boolean ruleClientFidele(CustomerKpiData d) {
        return d.daysSinceLastPurchase <= 90
                && d.paymentRate >= 90;
    }

    private CrmRecommendationDTO build(CustomerKpiData d, String action, int urgencyScore) {
        String priority = urgencyScore >= 80 ? "HIGH" : urgencyScore >= 50 ? "MEDIUM" : "LOW";
        String segment = switch (action) {
            case "CLIENT_VIP" -> "VIP";
            case "CLIENT_FIDELE" -> "LOYAL";
            case "CLIENT_EN_CROISSANCE" -> "REGULAR";
            case "OFFRE_FIDELITE" -> "LOYAL";
            case "RELANCER_CLIENT" -> "AT_RISK";
            case "CLIENT_PERDU" -> "LOST";
            default -> "UNKNOWN";
        };
        String reason = buildReason(d, action);
        return CrmRecommendationDTO.builder()
                .customerId(d.customerId)
                .customerName(d.customerName)
                .action(action)
                .priority(priority)
                .urgencyScore(urgencyScore)
                .reason(reason)
                .segment(segment)
                .build();
    }

    private String buildReason(CustomerKpiData d, String action) {
        return switch (action) {
            case "CLIENT_PERDU" -> "Aucun achat depuis " + d.daysSinceLastPurchase + " jours · perdu";
            case "RELANCER_CLIENT" -> "Inactif depuis " + d.daysSinceLastPurchase + "j · relancer";
            case "OFFRE_FIDELITE" -> "Bon panier (" + Math.round(d.averageTicket) + " " + companyConfigService.getCurrency() + ") · " + d.invoiceCount + " achats · offrir fidélité";
            case "CLIENT_VIP" -> "Top CA · panier élevé (" + Math.round(d.averageTicket) + " " + companyConfigService.getCurrency() + ") · client VIP";
            case "CLIENT_EN_CROISSANCE" -> d.invoiceCount + " achats · potentiel à développer";
            case "CLIENT_FIDELE" -> "Client régulier · paiement ponctuel (" + Math.round(d.paymentRate) + "%)";
            default -> "";
        };
    }
}
