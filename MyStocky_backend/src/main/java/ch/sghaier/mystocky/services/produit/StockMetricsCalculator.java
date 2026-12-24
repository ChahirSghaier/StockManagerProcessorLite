package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.entities.stock.StockInfo;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;

@Component
public class StockMetricsCalculator {

    public void updateStockPercentage(StockInfo stockInfo) {
        BigDecimal current = stockInfo.getQuantiteActuelle() != null
                ? stockInfo.getQuantiteActuelle()
                : BigDecimal.ZERO;
        BigDecimal max = stockInfo.getQuantiteMax();

        if (max == null || max.compareTo(BigDecimal.ZERO) <= 0) {
            stockInfo.setPourcentageStock(null);
            return;
        }

        BigDecimal percentage = current
                .divide(max, 6, RoundingMode.HALF_UP)
                .multiply(new BigDecimal("100"))
                .setScale(2, RoundingMode.HALF_UP);
        stockInfo.setPourcentageStock(percentage);
    }
}
