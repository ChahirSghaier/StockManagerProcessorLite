package ch.sghaier.mystocky.services.pricing;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.*;

/**
 * R2.2-F: Unit tests for deterministic historical profit and margin computation.
 * Contract:
 *   profitHT = netHT - coutTotalHT   (null if either is null)
 *   margePct = profitHT / netHT × 100 (null if profitHT is null or netHT <= 0)
 *   profitHT = 0 is a VALID financial value, not "data unavailable"
 */
class HistoricalProfitMarginTest {

    @Nested
    @DisplayName("computeHistoricalProfitHT")
    class ProfitTests {

        @Test
        @DisplayName("Normal profit: netHT=150, cost=100 → profit=50")
        void normalProfit() {
            BigDecimal result = PricingDomainService.computeHistoricalProfitHT(
                    new BigDecimal("150.000"), new BigDecimal("100.000"));
            assertThat(result).isEqualByComparingTo("50.000");
        }

        @Test
        @DisplayName("Zero profit: vente au prix coûtant → profit=0 (valide)")
        void zeroProfit() {
            BigDecimal result = PricingDomainService.computeHistoricalProfitHT(
                    new BigDecimal("100.000"), new BigDecimal("100.000"));
            assertThat(result).isEqualByComparingTo("0.000");
            assertNotNull(result, "Profit = 0 est valide, ne doit pas être null");
        }

        @Test
        @DisplayName("Loss: netHT=80, cost=100 → profit=-20")
        void loss() {
            BigDecimal result = PricingDomainService.computeHistoricalProfitHT(
                    new BigDecimal("80.000"), new BigDecimal("100.000"));
            assertThat(result).isEqualByComparingTo("-20.000");
        }

        @Test
        @DisplayName("Legacy: coutTotalHT=null → profit=null")
        void legacyNullCost() {
            BigDecimal result = PricingDomainService.computeHistoricalProfitHT(
                    new BigDecimal("150.000"), null);
            assertNull(result, "Coût historique absent → profit indisponible");
        }

        @Test
        @DisplayName("null netHT → profit=null")
        void nullNetHT() {
            BigDecimal result = PricingDomainService.computeHistoricalProfitHT(
                    null, new BigDecimal("100.000"));
            assertNull(result, "netHT absent → profit indisponible");
        }

        @Test
        @DisplayName("Both null → profit=null")
        void bothNull() {
            BigDecimal result = PricingDomainService.computeHistoricalProfitHT(null, null);
            assertNull(result);
        }
    }

    @Nested
    @DisplayName("computeHistoricalMarginPct")
    class MarginTests {

        @Test
        @DisplayName("Normal margin: profit=50, netHT=150 → 33.33%")
        void normalMargin() {
            Double result = PricingDomainService.computeHistoricalMarginPct(
                    new BigDecimal("50.000"), new BigDecimal("150.000"));
            assertNotNull(result);
            assertThat(result).isEqualTo(33.33);
        }

        @Test
        @DisplayName("Zero margin: profit=0, netHT=100 → 0.00%")
        void zeroMargin() {
            Double result = PricingDomainService.computeHistoricalMarginPct(
                    new BigDecimal("0.000"), new BigDecimal("100.000"));
            assertNotNull(result, "Marge = 0% est valide");
            assertThat(result).isEqualTo(0.00);
        }

        @Test
        @DisplayName("Negative margin (loss): profit=-20, netHT=80 → -25.00%")
        void negativeMargin() {
            Double result = PricingDomainService.computeHistoricalMarginPct(
                    new BigDecimal("-20.000"), new BigDecimal("80.000"));
            assertNotNull(result);
            assertThat(result).isEqualTo(-25.00);
        }

        @Test
        @DisplayName("null profitHT → margin=null")
        void nullProfit() {
            Double result = PricingDomainService.computeHistoricalMarginPct(
                    null, new BigDecimal("150.000"));
            assertNull(result);
        }

        @Test
        @DisplayName("netHT=0 → margin=null (division by zero guard)")
        void zeroNetHT() {
            Double result = PricingDomainService.computeHistoricalMarginPct(
                    new BigDecimal("0.000"), BigDecimal.ZERO);
            assertNull(result, "netHT = 0 → marge indisponible");
        }

        @Test
        @DisplayName("netHT negative → margin=null")
        void negativeNetHT() {
            Double result = PricingDomainService.computeHistoricalMarginPct(
                    new BigDecimal("-10.000"), new BigDecimal("-50.000"));
            assertNull(result, "netHT négatif → marge indisponible");
        }

        @Test
        @DisplayName("100% margin: profit=100, netHT=100 → 100.00%")
        void fullMargin() {
            Double result = PricingDomainService.computeHistoricalMarginPct(
                    new BigDecimal("100.000"), new BigDecimal("100.000"));
            assertNotNull(result);
            assertThat(result).isEqualTo(100.00);
        }
    }

    @Nested
    @DisplayName("End-to-end: computeHistoricalProfitHT → computeHistoricalMarginPct")
    class E2ETests {

        @Test
        @DisplayName("Multi-unit: 2 cartons × 22.50/pièce (48 pièces) → cost=1080, net=1440 → profit=360, margin=25%")
        void multiUnitScenario() {
            BigDecimal netHT = new BigDecimal("1440.000"); // 48 × 30
            BigDecimal coutTotalHT = new BigDecimal("1080.000"); // 48 × 22.50

            BigDecimal profitHT = PricingDomainService.computeHistoricalProfitHT(netHT, coutTotalHT);
            assertThat(profitHT).isEqualByComparingTo("360.000");

            Double margePct = PricingDomainService.computeHistoricalMarginPct(profitHT, netHT);
            assertNotNull(margePct);
            assertThat(margePct).isEqualTo(25.00);
        }

        @Test
        @DisplayName("Legacy pipeline: null cost → null profit → null margin")
        void legacyPipeline() {
            BigDecimal profitHT = PricingDomainService.computeHistoricalProfitHT(
                    new BigDecimal("150.000"), null);
            assertNull(profitHT);

            Double margePct = PricingDomainService.computeHistoricalMarginPct(profitHT, new BigDecimal("150.000"));
            assertNull(margePct);
        }
    }
}
