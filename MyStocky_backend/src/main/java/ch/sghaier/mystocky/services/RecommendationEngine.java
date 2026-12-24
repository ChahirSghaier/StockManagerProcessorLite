package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.stock.RecommendationContext;
import ch.sghaier.mystocky.dto.stock.RecommendationDTO;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Optional;

@Service
@RequiredArgsConstructor
public class RecommendationEngine {

    private final CompanyConfigService companyConfigService;

    public record ProductKpiData(
            String productId,
            String productName,
            String sku,
            int healthScore,
            double rotationDays,
            String velocityState,
            String abcClass,
            double marginPercent,
            long currentStock,
            double stockValueTtc,
            long daysSinceLastSale,
            boolean isDeadStock
    ) {}

    public Optional<RecommendationDTO> evaluate(ProductKpiData data) {
        if (data == null) return Optional.empty();

        // Rule chain: first match wins
        if (ruleDiscontinue(data)) return Optional.of(build(data, "DISCONTINUE", 100));
        if (ruleLiquidate(data)) return Optional.of(build(data, "LIQUIDATE", 90));
        if (ruleReorder(data)) return Optional.of(build(data, "REORDER", 80));
        if (rulePromote(data)) return Optional.of(build(data, "PROMOTE", 50));
        if (ruleMonitor(data)) return Optional.of(build(data, "MONITOR", 20));
        if (ruleStar(data)) return Optional.of(build(data, "STAR", 10));

        return Optional.empty();
    }

    boolean ruleDiscontinue(ProductKpiData d) {
        return d.isDeadStock && "C".equals(d.abcClass);
    }

    boolean ruleLiquidate(ProductKpiData d) {
        return d.isDeadStock && d.currentStock > 0;
    }

    boolean ruleReorder(ProductKpiData d) {
        return !d.isDeadStock
                && "FAST_MOVING".equals(d.velocityState)
                && "A".equals(d.abcClass)
                && d.rotationDays < 30;
    }

    boolean rulePromote(ProductKpiData d) {
        return !d.isDeadStock
                && d.marginPercent >= 25
                && ("B".equals(d.abcClass) || "C".equals(d.abcClass))
                && d.healthScore >= 40;
    }

    boolean ruleMonitor(ProductKpiData d) {
        return !d.isDeadStock && d.healthScore >= 40 && d.healthScore < 60;
    }

    boolean ruleStar(ProductKpiData d) {
        return d.healthScore >= 80;
    }

    private RecommendationDTO build(ProductKpiData d, String action, int urgencyScore) {
        String priority = urgencyScore >= 80 ? "HIGH" : urgencyScore >= 50 ? "MEDIUM" : "LOW";
        String reason = buildReason(d, action);
        return RecommendationDTO.builder()
                .productId(d.productId)
                .productName(d.productName)
                .sku(d.sku)
                .action(action)
                .priority(priority)
                .urgencyScore(urgencyScore)
                .reason(reason)
                .context(RecommendationContext.builder()
                        .healthScore(d.healthScore)
                        .rotationDays(d.rotationDays)
                        .velocityState(d.velocityState)
                        .abcClass(d.abcClass)
                        .marginPercent(d.marginPercent)
                        .currentStock(d.currentStock)
                        .stockValueTtc(java.math.BigDecimal.valueOf(d.stockValueTtc).setScale(2, java.math.RoundingMode.HALF_UP))
                        .daysSinceLastSale(d.daysSinceLastSale)
                        .build())
                .build();
    }

    private String buildReason(ProductKpiData d, String action) {
        return switch (action) {
            case "DISCONTINUE" -> "Stock mort · Classe C · arrêt recommandé";
            case "LIQUIDATE" -> "Stock mort · " + Math.round(d.stockValueTtc) + " " + companyConfigService.getCurrency() + " immobilisés · liquider";
            case "REORDER" -> "Produit A · rotation rapide · stock faible (" + Math.round(d.rotationDays) + "j)";
            case "PROMOTE" -> "Bonne marge (" + Math.round(d.marginPercent) + "%) · classe " + d.abcClass + " · potentiel à développer";
            case "MONITOR" -> "Santé modérée (" + d.healthScore + "/100) · surveiller l'évolution";
            case "STAR" -> "Top performance stable (" + d.healthScore + "/100)";
            default -> "";
        };
    }
}
