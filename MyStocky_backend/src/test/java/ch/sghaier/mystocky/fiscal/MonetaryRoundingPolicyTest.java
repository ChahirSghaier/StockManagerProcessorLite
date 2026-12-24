package ch.sghaier.mystocky.fiscal;

import ch.sghaier.mystocky.fiscal.currency.CurrencyDefinition;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.math.RoundingMode;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("S20.1-B: Monetary Precision & Contractual Rounding Tests")
class MonetaryRoundingPolicyTest {

    @Test
    @DisplayName("Should round TND amounts strictly to the nearest millime (0.001)")
    void shouldRoundTndToNearestMillime() {
        RoundingPolicy policy = RoundingPolicy.DEFAULT_TN;
        assertEquals(3, policy.scale());
        assertEquals(new BigDecimal("0.001"), policy.roundingIncrement());

        // Rounding down below half-millime
        BigDecimal down = policy.round(new BigDecimal("10.1234"));
        assertEquals(new BigDecimal("10.123"), down);

        // Rounding up at exactly half-millime with HALF_UP
        BigDecimal up = policy.round(new BigDecimal("10.1235"));
        assertEquals(new BigDecimal("10.124"), up);

        // Rounding up above half-millime
        BigDecimal upMore = policy.round(new BigDecimal("10.1236"));
        assertEquals(new BigDecimal("10.124"), upMore);
    }

    @Test
    @DisplayName("Should support decoupled scale and rounding increment (e.g. scale=2, increment=0.05)")
    void shouldSupportIndependentScaleAndIncrement() {
        RoundingPolicy cashFiveCents = new RoundingPolicy(2, new BigDecimal("0.05"), RoundingMode.HALF_UP);
        assertEquals(2, cashFiveCents.scale());
        assertEquals(new BigDecimal("0.05"), cashFiveCents.roundingIncrement());

        // 10.12 -> closer to 10.10 (10.12 / 0.05 = 202.4 -> 202 * 0.05 = 10.10)
        assertEquals(new BigDecimal("10.10"), cashFiveCents.round(new BigDecimal("10.12")));

        // 10.13 -> closer to 10.15 (10.13 / 0.05 = 202.6 -> 203 * 0.05 = 10.15)
        assertEquals(new BigDecimal("10.15"), cashFiveCents.round(new BigDecimal("10.13")));

        // 10.17 -> closer to 10.15 (10.17 / 0.05 = 203.4 -> 203 * 0.05 = 10.15)
        assertEquals(new BigDecimal("10.15"), cashFiveCents.round(new BigDecimal("10.17")));

        // 10.18 -> closer to 10.20 (10.18 / 0.05 = 203.6 -> 204 * 0.05 = 10.20)
        assertEquals(new BigDecimal("10.20"), cashFiveCents.round(new BigDecimal("10.18")));
    }

    @Test
    @DisplayName("Should create RoundingPolicy directly from CurrencyDefinition")
    void shouldCreateFromCurrencyDefinition() {
        CurrencyDefinition tnd = new CurrencyDefinition("TND", 788, "Dinar", "DT", 3, new BigDecimal("0.001"), true);
        RoundingPolicy policy = RoundingPolicy.fromCurrency(tnd);

        assertEquals(3, policy.scale());
        assertEquals(new BigDecimal("0.001"), policy.roundingIncrement());
        assertEquals(RoundingMode.HALF_UP, policy.roundingMode());

        BigDecimal rounded = policy.round(new BigDecimal("25.5555"));
        assertEquals(new BigDecimal("25.556"), rounded);
    }

    @Test
    @DisplayName("Should handle null safely by returning zero with correct scale")
    void shouldHandleNullSafely() {
        RoundingPolicy policy = RoundingPolicy.DEFAULT_TN;
        BigDecimal result = policy.round(null);
        assertNotNull(result);
        assertEquals(new BigDecimal("0.000"), result);
        assertEquals(3, result.scale());
    }

    @Test
    @DisplayName("Should preserve high working precision before contractual point of rounding")
    void shouldPreserveWorkingPrecisionBeforeContractualRounding() {
        // Simulating intermediate calculation without premature rounding:
        BigDecimal unitPriceHT = new BigDecimal("12.345678");
        BigDecimal quantity = new BigDecimal("3.5");
        BigDecimal vatRate = new BigDecimal("0.190000");

        // High working precision calculation
        BigDecimal grossHT = unitPriceHT.multiply(quantity); // 43.2098730
        BigDecimal vatAmount = grossHT.multiply(vatRate);     // 8.209875870000
        BigDecimal totalTTC = grossHT.add(vatAmount);        // 51.419748870000

        // Contractual rounding applied only at the final amounts
        RoundingPolicy policy = RoundingPolicy.DEFAULT_TN;
        BigDecimal finalHT = policy.round(grossHT);
        BigDecimal finalVat = policy.round(vatAmount);
        BigDecimal finalTTC = policy.round(totalTTC);

        assertEquals(new BigDecimal("43.210"), finalHT);
        assertEquals(new BigDecimal("8.210"), finalVat);
        assertEquals(new BigDecimal("51.420"), finalTTC);
    }
}
