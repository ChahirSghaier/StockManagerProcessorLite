package ch.sghaier.mystocky.dto.rule;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.math.BigDecimal;
import java.util.Map;

import org.junit.jupiter.api.Test;

class PricingRulesTest {

    @Test
    void emptyRulesRepresentMissingPriceWhileExplicitZeroRemainsValid() {
        assertNull(PricingRules.empty().unitPrice());

        PricingRules zeroPrice = new PricingRules(Map.of(), "piece", BigDecimal.ZERO, "PRODUCT");
        assertEquals(BigDecimal.ZERO, zeroPrice.unitPrice());
    }
}
