package ch.sghaier.mystocky.fiscal.tax;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("S20.2-A: AppliedTax & TaxSummaryLine Contractual Invariants")
class AppliedTaxContractTest {

    @Test
    @DisplayName("Should create valid AppliedTax and verify totalTTC equality")
    void shouldCreateValidAppliedTax() {
        AppliedTax tax = new AppliedTax(
                "TVA_19",
                "TVA Normale 19%",
                new BigDecimal("0.190"),
                new BigDecimal("100.000"),
                new BigDecimal("19.000"),
                false
        );

        assertEquals("TVA_19", tax.taxCode());
        assertEquals("TVA Normale 19%", tax.name());
        assertEquals(new BigDecimal("0.190"), tax.rate());
        assertEquals(new BigDecimal("100.000"), tax.taxableBase());
        assertEquals(new BigDecimal("19.000"), tax.taxAmount());
        assertFalse(tax.includedInPrice());
        assertEquals(new BigDecimal("119.000"), tax.totalTTC());
    }

    @Test
    @DisplayName("Should reject invalid AppliedTax arguments (nulls, blanks, negative amounts)")
    void shouldRejectInvalidAppliedTax() {
        assertThrows(NullPointerException.class, () -> new AppliedTax(
                null, "TVA 19%", new BigDecimal("0.19"), BigDecimal.TEN, BigDecimal.ONE, false
        ));
        assertThrows(IllegalArgumentException.class, () -> new AppliedTax(
                "   ", "TVA 19%", new BigDecimal("0.19"), BigDecimal.TEN, BigDecimal.ONE, false
        ));
        assertThrows(IllegalArgumentException.class, () -> new AppliedTax(
                "TVA_19", "TVA", new BigDecimal("-0.19"), BigDecimal.TEN, BigDecimal.ONE, false
        ));
        assertThrows(IllegalArgumentException.class, () -> new AppliedTax(
                "TVA_19", "TVA", new BigDecimal("0.19"), new BigDecimal("-10"), BigDecimal.ONE, false
        ));
        assertThrows(IllegalArgumentException.class, () -> new AppliedTax(
                "TVA_19", "TVA", new BigDecimal("0.19"), BigDecimal.TEN, new BigDecimal("-1"), false
        ));
    }

    @Test
    @DisplayName("Should create valid TaxSummaryLine and verify totalTTC equality")
    void shouldCreateValidTaxSummaryLine() {
        TaxSummaryLine line = new TaxSummaryLine(
                "TVA_13",
                "TVA Réduite 13%",
                new BigDecimal("0.130"),
                new BigDecimal("200.000"),
                new BigDecimal("26.000")
        );

        assertEquals("TVA_13", line.taxCode());
        assertEquals(new BigDecimal("0.130"), line.rate());
        assertEquals(new BigDecimal("200.000"), line.taxableBase());
        assertEquals(new BigDecimal("26.000"), line.taxAmount());
        assertEquals(new BigDecimal("226.000"), line.totalTTC());
    }

    @Test
    @DisplayName("Should enforce immutability on TaxCalculationResult")
    void shouldEnforceImmutabilityOnTaxCalculationResult() {
        AppliedTax lineTax = new AppliedTax(
                "TVA_19", "TVA 19%", new BigDecimal("0.19"), new BigDecimal("100"), new BigDecimal("19"), false
        );
        TaxSummaryLine summary = new TaxSummaryLine(
                "TVA_19", "TVA 19%", new BigDecimal("0.19"), new BigDecimal("100"), new BigDecimal("19")
        );

        TaxCalculationResult result = new TaxCalculationResult(
                List.of(lineTax),
                new BigDecimal("100"),
                new BigDecimal("19"),
                new BigDecimal("119"),
                List.of(summary)
        );

        assertThrows(UnsupportedOperationException.class, () -> result.lineTaxes().add(lineTax));
        assertThrows(UnsupportedOperationException.class, () -> result.taxSummary().add(summary));
    }
}
