package ch.sghaier.mystocky.procurement.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class PurchaseLineFinancialCalculator {

    private static final BigDecimal ONE_HUNDRED = new BigDecimal("100");
    public static final int MONEY_SCALE = 2;
    public static final RoundingMode MONEY_ROUNDING = RoundingMode.HALF_UP;

    private PurchaseLineFinancialCalculator() {
    }

    public record FinancialCalculationResult(
        BigDecimal grossHT,
        BigDecimal discountAmount,
        BigDecimal netHT,
        BigDecimal vatAmount,
        BigDecimal totalTTC
    ) {}

    public static FinancialCalculationResult calculate(
        BigDecimal unitPriceHT,
        double quantity,
        String discountType,
        BigDecimal discountValue,
        boolean vatApplicable,
        BigDecimal vatRate
    ) {
        if (unitPriceHT == null) {
            throw new IllegalArgumentException("unit price is required");
        }
        if (unitPriceHT.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("unit price cannot be negative");
        }
        if (quantity < 0) {
            throw new IllegalArgumentException("quantity cannot be negative");
        }

        BigDecimal safeDiscountValue = discountValue == null ? BigDecimal.ZERO : discountValue;
        BigDecimal grossHT = unitPriceHT.multiply(BigDecimal.valueOf(quantity))
            .setScale(10, RoundingMode.HALF_UP);

        String normalizedType = normalizeDiscountType(discountType);
        BigDecimal discountAmount;
        switch (normalizedType) {
            case "NONE" -> discountAmount = BigDecimal.ZERO;
            case "PERCENTAGE", "PERCENT" -> {
                if (safeDiscountValue.compareTo(BigDecimal.ZERO) < 0 || safeDiscountValue.compareTo(ONE_HUNDRED) > 0) {
                    throw new IllegalArgumentException("discount percentage must be between 0 and 100");
                }
                discountAmount = grossHT.multiply(safeDiscountValue)
                    .divide(ONE_HUNDRED, 10, RoundingMode.HALF_UP);
            }
            case "AMOUNT", "FIXED" -> {
                if (safeDiscountValue.compareTo(BigDecimal.ZERO) < 0) {
                    throw new IllegalArgumentException("discount amount cannot be negative");
                }
                if (safeDiscountValue.compareTo(grossHT) > 0) {
                    throw new IllegalArgumentException("discount cannot exceed gross amount");
                }
                discountAmount = safeDiscountValue;
            }
            default -> throw new IllegalArgumentException("unsupported discount type: " + discountType);
        }

        BigDecimal netHT = grossHT.subtract(discountAmount);
        if (netHT.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("net amount cannot be negative");
        }

        BigDecimal safeVatRate = vatApplicable ? (vatRate == null ? BigDecimal.ZERO : vatRate) : BigDecimal.ZERO;
        if (safeVatRate.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("VAT rate cannot be negative");
        }

        BigDecimal vatAmount = vatApplicable
            ? netHT.multiply(safeVatRate).divide(ONE_HUNDRED, 10, RoundingMode.HALF_UP)
            : BigDecimal.ZERO;

        BigDecimal totalTTC = netHT.add(vatAmount)
            .setScale(MONEY_SCALE, MONEY_ROUNDING);

        return new FinancialCalculationResult(
            grossHT.setScale(MONEY_SCALE, MONEY_ROUNDING),
            discountAmount.setScale(MONEY_SCALE, MONEY_ROUNDING),
            netHT.setScale(MONEY_SCALE, MONEY_ROUNDING),
            vatAmount.setScale(MONEY_SCALE, MONEY_ROUNDING),
            totalTTC
        );
    }

    private static String normalizeDiscountType(String discountType) {
        if (discountType == null || discountType.isBlank()) {
            return "NONE";
        }
        String normalized = discountType.trim().toUpperCase();
        return switch (normalized) {
            case "PERCENT", "PERCENTAGE" -> "PERCENTAGE";
            case "FIXED", "AMOUNT" -> "AMOUNT";
            case "NONE" -> "NONE";
            default -> normalized;
        };
    }
}
