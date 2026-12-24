package ch.sghaier.mystocky.services.pricing;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;

class VatServiceTest {

    private final VatService vat = new VatService();
    private final BigDecimal rate = new BigDecimal("0.19");

    @Test
    void toHT_shouldExtractHTfromTTC() {
        BigDecimal result = vat.toHT(new BigDecimal("119"), rate);
        assertEquals(new BigDecimal("100.00"), result);
    }

    @Test
    void toTTC_shouldComputeTTCfromHT() {
        BigDecimal result = vat.toTTC(new BigDecimal("100"), rate);
        assertEquals(new BigDecimal("119.00"), result);
    }

    @Test
    void getVAT_shouldComputeTaxFromTTC() {
        BigDecimal result = vat.getVAT(new BigDecimal("119"), rate);
        assertEquals(new BigDecimal("19.00"), result);
    }

    @Test
    void computeMargin_shouldReturnHTbasedMargin() {
        BigDecimal result = vat.computeMargin(
                new BigDecimal("119"),    // sale TTC = 119
                new BigDecimal("59.50"),  // purchase TTC = 59.50
                rate
        );
        // saleHT = 100, purchaseHT = 50, margin = 50
        assertEquals(new BigDecimal("50.00"), result);
    }

    @Test
    void computeMargin_zeroOnNullInput() {
        assertEquals(BigDecimal.ZERO, vat.computeMargin(null, BigDecimal.TEN, rate));
        assertEquals(BigDecimal.ZERO, vat.computeMargin(BigDecimal.TEN, null, rate));
        assertEquals(BigDecimal.ZERO, vat.computeMargin(BigDecimal.TEN, BigDecimal.TEN, null));
    }

    @Test
    void toHT_zeroForNullInput() {
        assertEquals(BigDecimal.ZERO, vat.toHT(null, rate));
        assertEquals(BigDecimal.ZERO, vat.toHT(BigDecimal.TEN, null));
    }
}
