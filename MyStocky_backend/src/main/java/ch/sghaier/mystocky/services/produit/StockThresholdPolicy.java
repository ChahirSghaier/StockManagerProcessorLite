package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.entities.stock.StockInfo;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

@Component
public class StockThresholdPolicy {
    private static final BigDecimal DEFAULT_MIN_THRESHOLD = BigDecimal.TEN;

    public ThresholdCrossing detectMinCrossing(StockInfo stockInfo, BigDecimal oldQty, BigDecimal newQty) {
        BigDecimal min = getEffectiveMin(stockInfo);

        boolean wasAboveMin = oldQty.compareTo(min) > 0;
        boolean isAtOrBelowMin = newQty.compareTo(min) <= 0;
        if (wasAboveMin && isAtOrBelowMin) {
            return ThresholdCrossing.BELOW_MIN_REACHED;
        }

        boolean wasAtOrBelowMin = oldQty.compareTo(min) <= 0;
        boolean isAboveMin = newQty.compareTo(min) > 0;
        if (wasAtOrBelowMin && isAboveMin) {
            return ThresholdCrossing.ABOVE_MIN_RECOVERED;
        }

        return ThresholdCrossing.NONE;
    }

    public BigDecimal getEffectiveMin(StockInfo stockInfo) {
        if (stockInfo == null || stockInfo.getQuantiteMin() == null) {
            return DEFAULT_MIN_THRESHOLD;
        }
        return stockInfo.getQuantiteMin();
    }

    public String resolveUnitStatus(StockInfo stockInfo) {
        BigDecimal quantite = stockInfo.getQuantiteActuelle() != null ? stockInfo.getQuantiteActuelle() : BigDecimal.ZERO;
        if (quantite.compareTo(BigDecimal.ZERO) <= 0) {
            return "RUPTURE";
        }
        BigDecimal min = getEffectiveMin(stockInfo);
        if (quantite.compareTo(min) <= 0) {
            return "BAS";
        }
        return "EN_STOCK";
    }

    public void validateBoundaries(StockInfo stockInfo) {
        BigDecimal current = stockInfo.getQuantiteActuelle();
        BigDecimal min = stockInfo.getQuantiteMin();
        BigDecimal max = stockInfo.getQuantiteMax();

        if (current != null && current.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Quantite actuelle ne peut pas etre negative");
        }
        if (min != null && min.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Quantite min ne peut pas etre negative");
        }
        if (max != null && max.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Quantite max ne peut pas etre negative");
        }
        if (min != null && max != null && min.compareTo(max) > 0) {
            throw new IllegalArgumentException("Quantite min doit etre <= quantite max");
        }
        if (current != null && max != null && current.compareTo(max) > 0) {
            throw new IllegalArgumentException("Quantite actuelle doit etre <= quantite max");
        }
    }

    public enum ThresholdCrossing {
        NONE,
        BELOW_MIN_REACHED,
        ABOVE_MIN_RECOVERED
    }
}
