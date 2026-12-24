package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.entities.stock.StockInfo;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class StockMetricsCalculatorTest {

    private final StockMetricsCalculator calculator = new StockMetricsCalculator();

    @Test
    void updateStockPercentageShouldSetNullWhenMaxIsNull() {
        StockInfo stock = StockInfo.builder()
                .quantiteActuelle(new BigDecimal("20"))
                .quantiteMax(null)
                .build();

        calculator.updateStockPercentage(stock);

        assertNull(stock.getPourcentageStock());
    }

    @Test
    void updateStockPercentageShouldSetNullWhenMaxIsZero() {
        StockInfo stock = StockInfo.builder()
                .quantiteActuelle(new BigDecimal("20"))
                .quantiteMax(BigDecimal.ZERO)
                .build();

        calculator.updateStockPercentage(stock);

        assertNull(stock.getPourcentageStock());
    }

    @Test
    void updateStockPercentageShouldComputeExpectedValue() {
        StockInfo stock = StockInfo.builder()
                .quantiteActuelle(new BigDecimal("50"))
                .quantiteMax(new BigDecimal("200"))
                .build();

        calculator.updateStockPercentage(stock);

        assertEquals(new BigDecimal("25.00"), stock.getPourcentageStock());
    }
}
