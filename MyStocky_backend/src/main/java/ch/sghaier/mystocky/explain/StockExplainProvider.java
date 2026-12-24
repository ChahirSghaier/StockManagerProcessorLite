package ch.sghaier.mystocky.explain;

import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class StockExplainProvider implements ExplainProvider {

    private final JpaStockBalanceRepository stockBalanceRepo;

    @Override
    public boolean supports(EntityType entityType) {
        return entityType == EntityType.STOCK;
    }

    @Override
    public ExplainContext explain(String entityId) {
        List<StockBalanceJpa> balances = stockBalanceRepo.findByProduct_Id(entityId);
        if (balances.isEmpty()) {
            return ExplainContext.builder()
                    .summary("No stock balance records found for product: " + entityId)
                    .confidence(ConfidenceLevel.LOW)
                    .build();
        }

        List<ExplanationItem> reasons = new ArrayList<>();
        List<String> events = new ArrayList<>();
        double totalQuantity = 0.0;

        for (StockBalanceJpa b : balances) {
            totalQuantity += b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0.0;
            String locInfo = String.format(
                    "Emplacement %s : %.2f unitÃ©s",
                    b.getLocationCode(),
                    b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0.0);
            reasons.add(ExplanationItem.builder()
                    .domain("STOCK")
                    .message(locInfo)
                    .source("StockBalance#" + b.getId())
                    .impact(b.getCurrentQuantity() != null && b.getCurrentQuantity() < 5
                            ? ImpactLevel.HIGH : ImpactLevel.LOW)
                    .build());

            if (b.getLastMovementTimestamp() != null) {
                events.add("Dernier mouvement: " + b.getLastMovementTimestamp());
            }
        }

        String summary = String.format(
                "Produit %s : %.2f unitÃ©s sur %d emplacement(s)",
                entityId, totalQuantity, balances.size());

        return ExplainContext.builder()
                .reasons(reasons)
                .relatedEvents(events)
                .confidence(ConfidenceLevel.HIGH)
                .summary(summary)
                .build();
    }
}
