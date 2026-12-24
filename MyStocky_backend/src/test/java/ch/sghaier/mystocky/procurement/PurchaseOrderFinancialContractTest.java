package ch.sghaier.mystocky.procurement;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.math.RoundingMode;

import static org.junit.jupiter.api.Assertions.*;

class PurchaseOrderFinancialContractTest {

    private static final BigDecimal ONE_HUNDRED = new BigDecimal("100");
    private static final int MONEY_SCALE = 2;
    private static final RoundingMode MONEY_ROUNDING = RoundingMode.HALF_UP;

    @Test
    @DisplayName("A1. No discount keeps gross, net and VAT as expected")
    void noDiscountCalculatesExpectedTotals() {
        LineFinancialSnapshot snapshot = calculateLine(
            new BigDecimal("10"),
            new BigDecimal("100"),
            "NONE",
            BigDecimal.ZERO,
            new BigDecimal("19"),
            true
        );

        assertEquals(new BigDecimal("1000.00"), snapshot.grossHT());
        assertEquals(new BigDecimal("0.00"), snapshot.discountAmount());
        assertEquals(new BigDecimal("1000.00"), snapshot.netHT());
        assertEquals(new BigDecimal("190.00"), snapshot.vatAmount());
        assertEquals(new BigDecimal("1190.00"), snapshot.totalTTC());
    }

    @Test
    @DisplayName("A2. Percentage discount is applied to gross HT before VAT")
    void percentageDiscountUsesGrossAsBase() {
        LineFinancialSnapshot snapshot = calculateLine(
            new BigDecimal("10"),
            new BigDecimal("100"),
            "PERCENTAGE",
            new BigDecimal("10"),
            new BigDecimal("19"),
            true
        );

        assertEquals(new BigDecimal("1000.00"), snapshot.grossHT());
        assertEquals(new BigDecimal("100.00"), snapshot.discountAmount());
        assertEquals(new BigDecimal("900.00"), snapshot.netHT());
        assertEquals(new BigDecimal("171.00"), snapshot.vatAmount());
        assertEquals(new BigDecimal("1071.00"), snapshot.totalTTC());
    }

    @Test
    @DisplayName("A3. Absolute discount is applied as a fixed amount on the line")
    void absoluteDiscountUsesFixedAmount() {
        LineFinancialSnapshot snapshot = calculateLine(
            new BigDecimal("10"),
            new BigDecimal("100"),
            "AMOUNT",
            new BigDecimal("50"),
            new BigDecimal("19"),
            true
        );

        assertEquals(new BigDecimal("1000.00"), snapshot.grossHT());
        assertEquals(new BigDecimal("50.00"), snapshot.discountAmount());
        assertEquals(new BigDecimal("950.00"), snapshot.netHT());
        assertEquals(new BigDecimal("180.50"), snapshot.vatAmount());
        assertEquals(new BigDecimal("1130.50"), snapshot.totalTTC());
    }

    @Test
    @DisplayName("A4. VAT disabled means the line remains at net HT")
    void vatDisabledProducesNoTax() {
        LineFinancialSnapshot snapshot = calculateLine(
            new BigDecimal("10"),
            new BigDecimal("100"),
            "PERCENTAGE",
            new BigDecimal("10"),
            new BigDecimal("19"),
            false
        );

        assertEquals(new BigDecimal("1000.00"), snapshot.grossHT());
        assertEquals(new BigDecimal("100.00"), snapshot.discountAmount());
        assertEquals(new BigDecimal("900.00"), snapshot.netHT());
        assertEquals(new BigDecimal("0.00"), snapshot.vatAmount());
        assertEquals(new BigDecimal("900.00"), snapshot.totalTTC());
    }

    @Test
    @DisplayName("A5. Fractional quantities are supported and calculated with high precision")
    void fractionalQuantityIsSupported() {
        LineFinancialSnapshot snapshot = calculateLine(
            new BigDecimal("2.5"),
            new BigDecimal("100"),
            "PERCENTAGE",
            new BigDecimal("10"),
            new BigDecimal("19"),
            true
        );

        assertEquals(new BigDecimal("250.00"), snapshot.grossHT());
        assertEquals(new BigDecimal("25.00"), snapshot.discountAmount());
        assertEquals(new BigDecimal("225.00"), snapshot.netHT());
        assertEquals(new BigDecimal("42.75"), snapshot.vatAmount());
        assertEquals(new BigDecimal("267.75"), snapshot.totalTTC());
    }

    @Test
    @DisplayName("A6. 100% discount reduces the line to zero net before VAT")
    void fullDiscountProducesZeroNet() {
        LineFinancialSnapshot snapshot = calculateLine(
            new BigDecimal("10"),
            new BigDecimal("100"),
            "PERCENTAGE",
            new BigDecimal("100"),
            new BigDecimal("19"),
            true
        );

        assertEquals(new BigDecimal("1000.00"), snapshot.grossHT());
        assertEquals(new BigDecimal("1000.00"), snapshot.discountAmount());
        assertEquals(new BigDecimal("0.00"), snapshot.netHT());
        assertEquals(new BigDecimal("0.00"), snapshot.vatAmount());
        assertEquals(new BigDecimal("0.00"), snapshot.totalTTC());
    }

    @Test
    @DisplayName("B1. Discount cannot exceed gross amount")
    void discountGreaterThanGrossIsRejected() {
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
            () -> calculateLine(
                new BigDecimal("10"),
                new BigDecimal("100"),
                "AMOUNT",
                new BigDecimal("2000"),
                new BigDecimal("19"),
                true
            )
        );

        assertTrue(ex.getMessage().contains("discount"));
    }

    @Test
    @DisplayName("B2. Negative VAT rate is rejected")
    void negativeVatRateIsRejected() {
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
            () -> calculateLine(
                new BigDecimal("10"),
                new BigDecimal("100"),
                "NONE",
                BigDecimal.ZERO,
                new BigDecimal("-19"),
                true
            )
        );

        assertTrue(ex.getMessage().contains("VAT"));
    }

    @Test
    @DisplayName("B3. Negative quantity is rejected")
    void negativeQuantityIsRejected() {
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
            () -> calculateLine(
                new BigDecimal("-1"),
                new BigDecimal("100"),
                "NONE",
                BigDecimal.ZERO,
                new BigDecimal("19"),
                true
            )
        );

        assertTrue(ex.getMessage().contains("quantity"));
    }

    @Test
    @DisplayName("B4. Invalid percentage discount is rejected")
    void invalidPercentageDiscountIsRejected() {
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
            () -> calculateLine(
                new BigDecimal("10"),
                new BigDecimal("100"),
                "PERCENTAGE",
                new BigDecimal("110"),
                new BigDecimal("19"),
                true
            )
        );

        assertTrue(ex.getMessage().contains("discount"));
    }

    @Test
    @DisplayName("C1. Historical purchase line remains stable even after ProductPricing change")
    void historicalPurchaseLineIsIndependentFromCurrentProductConfiguration() {
        ProductPricingConfiguration current = new ProductPricingConfiguration(new BigDecimal("100"), new BigDecimal("19"));
        HistoricalPurchaseLineSnapshot snapshot = new HistoricalPurchaseLineSnapshot(
            new BigDecimal("10"),
            new BigDecimal("100"),
            "PERCENTAGE",
            new BigDecimal("10"),
            new BigDecimal("19")
        );

        current = new ProductPricingConfiguration(new BigDecimal("150"), new BigDecimal("20"));

        assertEquals(money(new BigDecimal("100")), money(snapshot.unitPriceHT()));
        assertEquals(money(new BigDecimal("19")), money(snapshot.vatRate()));
        assertEquals(money(new BigDecimal("10")), money(snapshot.discountRate()));
        assertEquals(money(new BigDecimal("100.00")), money(snapshot.discountAmount()));
        assertEquals(money(new BigDecimal("900.00")), money(snapshot.netHT()));
        assertEquals(money(new BigDecimal("171.00")), money(snapshot.vatAmount()));
        assertEquals(money(new BigDecimal("1071.00")), money(snapshot.totalTTC()));
        assertNotEquals(current.unitPriceHT(), snapshot.unitPriceHT());
        assertNotEquals(current.vatRate(), snapshot.vatRate());
    }

    private static LineFinancialSnapshot calculateLine(
        BigDecimal quantity,
        BigDecimal unitPriceHT,
        String discountType,
        BigDecimal discountValue,
        BigDecimal vatRate,
        boolean vatApplicable
    ) {
        requirePositiveQuantity(quantity);
        requirePositiveUnitPrice(unitPriceHT);
        requireValidVatRate(vatRate, vatApplicable);

        BigDecimal grossHT = quantity.multiply(unitPriceHT).setScale(10, RoundingMode.HALF_UP);
        BigDecimal discountAmount = switch (discountType) {
            case "NONE" -> BigDecimal.ZERO;
            case "PERCENTAGE" -> {
                requireWithinPercentageRange(discountValue);
                BigDecimal percent = discountValue.divide(ONE_HUNDRED, 10, RoundingMode.HALF_UP);
                yield grossHT.multiply(percent).setScale(10, RoundingMode.HALF_UP);
            }
            case "AMOUNT" -> {
                BigDecimal fixedAmount = discountValue.setScale(10, RoundingMode.HALF_UP);
                if (fixedAmount.compareTo(grossHT) > 0) {
                    throw new IllegalArgumentException("discount cannot exceed gross amount");
                }
                yield fixedAmount;
            }
            default -> throw new IllegalArgumentException("unsupported discount type: " + discountType);
        };

        BigDecimal netHT = grossHT.subtract(discountAmount);
        if (netHT.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("net amount cannot be negative");
        }

        BigDecimal vatAmount = BigDecimal.ZERO;
        if (vatApplicable) {
            vatAmount = netHT.multiply(vatRate).divide(ONE_HUNDRED, 10, RoundingMode.HALF_UP);
        }

        BigDecimal totalTTC = netHT.add(vatAmount);
        return new LineFinancialSnapshot(
            grossHT.setScale(MONEY_SCALE, MONEY_ROUNDING),
            discountAmount.setScale(MONEY_SCALE, MONEY_ROUNDING),
            netHT.setScale(MONEY_SCALE, MONEY_ROUNDING),
            vatAmount.setScale(MONEY_SCALE, MONEY_ROUNDING),
            totalTTC.setScale(MONEY_SCALE, MONEY_ROUNDING)
        );
    }

    private static BigDecimal money(BigDecimal amount) {
        return amount.setScale(MONEY_SCALE, MONEY_ROUNDING);
    }

    private static void requirePositiveQuantity(BigDecimal quantity) {
        if (quantity.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("quantity must be non-negative");
        }
    }

    private static void requirePositiveUnitPrice(BigDecimal unitPriceHT) {
        if (unitPriceHT.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("unitPriceHT must be non-negative");
        }
    }

    private static void requireValidVatRate(BigDecimal vatRate, boolean vatApplicable) {
        if (!vatApplicable) {
            return;
        }
        if (vatRate.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("VAT rate cannot be negative");
        }
    }

    private static void requireWithinPercentageRange(BigDecimal discountValue) {
        if (discountValue.compareTo(BigDecimal.ZERO) < 0 || discountValue.compareTo(new BigDecimal("100")) > 0) {
            throw new IllegalArgumentException("discount percentage must be between 0 and 100");
        }
    }

    private record ProductPricingConfiguration(BigDecimal unitPriceHT, BigDecimal vatRate) {}

    private record HistoricalPurchaseLineSnapshot(
        BigDecimal quantity,
        BigDecimal unitPriceHT,
        String discountType,
        BigDecimal discountRate,
        BigDecimal vatRate
    ) {
        BigDecimal grossHT() {
            return quantity.multiply(unitPriceHT).setScale(10, RoundingMode.HALF_UP);
        }

        BigDecimal discountAmount() {
            BigDecimal percent = discountRate.divide(ONE_HUNDRED, 10, RoundingMode.HALF_UP);
            return grossHT().multiply(percent).setScale(10, RoundingMode.HALF_UP);
        }

        BigDecimal netHT() {
            return grossHT().subtract(discountAmount()).setScale(10, RoundingMode.HALF_UP);
        }

        BigDecimal vatAmount() {
            return netHT().multiply(vatRate).divide(ONE_HUNDRED, 10, RoundingMode.HALF_UP)
                .setScale(10, RoundingMode.HALF_UP);
        }

        BigDecimal totalTTC() {
            return netHT().add(vatAmount()).setScale(2, MONEY_ROUNDING);
        }
    }

    private record LineFinancialSnapshot(
        BigDecimal grossHT,
        BigDecimal discountAmount,
        BigDecimal netHT,
        BigDecimal vatAmount,
        BigDecimal totalTTC
    ) {}
}
