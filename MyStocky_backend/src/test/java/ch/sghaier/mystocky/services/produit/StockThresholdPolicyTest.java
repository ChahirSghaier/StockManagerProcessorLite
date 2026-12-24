package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.entities.stock.StockInfo;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class StockThresholdPolicyTest {

    private final StockThresholdPolicy policy = new StockThresholdPolicy();

    @Test
    void detectMinCrossingShouldUseDefaultThresholdWhenMinIsNull() {
        StockInfo stock = StockInfo.builder()
                .unite("l")
                .quantiteMin(null)
                .build();

        StockThresholdPolicy.ThresholdCrossing crossing = policy.detectMinCrossing(
                stock,
                new BigDecimal("12"),
                new BigDecimal("9")
        );

        assertEquals(StockThresholdPolicy.ThresholdCrossing.BELOW_MIN_REACHED, crossing);
    }

    @Test
    void detectMinCrossingShouldReturnBelowMinReached() {
        StockInfo stock = StockInfo.builder()
                .unite("l")
                .quantiteMin(new BigDecimal("10"))
                .build();

        StockThresholdPolicy.ThresholdCrossing crossing = policy.detectMinCrossing(
                stock,
                new BigDecimal("11"),
                new BigDecimal("10")
        );

        assertEquals(StockThresholdPolicy.ThresholdCrossing.BELOW_MIN_REACHED, crossing);
    }

    @Test
    void detectMinCrossingShouldReturnAboveMinRecovered() {
        StockInfo stock = StockInfo.builder()
                .unite("l")
                .quantiteMin(new BigDecimal("10"))
                .build();

        StockThresholdPolicy.ThresholdCrossing crossing = policy.detectMinCrossing(
                stock,
                new BigDecimal("8"),
                new BigDecimal("12")
        );

        assertEquals(StockThresholdPolicy.ThresholdCrossing.ABOVE_MIN_RECOVERED, crossing);
    }

    @Test
    void validateBoundariesShouldFailWhenMinIsNegative() {
        StockInfo stock = StockInfo.builder()
                .quantiteMin(new BigDecimal("-1"))
                .build();

        assertThrows(IllegalArgumentException.class, () -> policy.validateBoundaries(stock));
    }

    @Test
    void validateBoundariesShouldFailWhenMinGreaterThanMax() {
        StockInfo stock = StockInfo.builder()
                .quantiteMin(new BigDecimal("11"))
                .quantiteMax(new BigDecimal("10"))
                .build();

        assertThrows(IllegalArgumentException.class, () -> policy.validateBoundaries(stock));
    }

    @Test
    void validateBoundariesShouldFailWhenCurrentIsNegative() {
        StockInfo stock = StockInfo.builder()
                .quantiteActuelle(new BigDecimal("-0.01"))
                .build();

        assertThrows(IllegalArgumentException.class, () -> policy.validateBoundaries(stock));
    }

    @Test
    void validateBoundariesShouldFailWhenCurrentGreaterThanMax() {
        StockInfo stock = StockInfo.builder()
                .quantiteActuelle(new BigDecimal("101"))
                .quantiteMax(new BigDecimal("100"))
                .build();

        assertThrows(IllegalArgumentException.class, () -> policy.validateBoundaries(stock));
    }

    @Test
    void resolveUnitStatusShouldReturnBasWhenAtOrBelowEffectiveMin() {
        StockInfo stock = StockInfo.builder()
                .quantiteActuelle(new BigDecimal("9"))
                .quantiteMin(null)
                .build();

        assertEquals("BAS", policy.resolveUnitStatus(stock));
    }
}
