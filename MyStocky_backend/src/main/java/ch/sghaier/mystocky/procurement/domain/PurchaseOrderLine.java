package ch.sghaier.mystocky.procurement.domain;

import java.math.BigDecimal;

public record PurchaseOrderLine(
    String productId,
    String unit,
    double orderedQuantity,
    double receivedQuantity,
    BigDecimal unitPrice,
    String discountType,
    BigDecimal discountValue,
    BigDecimal discountAmount,
    BigDecimal grossHT,
    BigDecimal netHT,
    boolean vatApplicable,
    BigDecimal vatRate,
    BigDecimal vatAmount,
    BigDecimal totalTTC,
    PurchaseOrderLineStatus status
) {
    public PurchaseOrderLine(String productId, String unit, double orderedQuantity, BigDecimal unitPrice) {
        this(
            productId,
            unit,
            orderedQuantity,
            0.0,
            unitPrice,
            "NONE",
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            PurchaseLineFinancialCalculator.calculate(unitPrice, orderedQuantity, "NONE", BigDecimal.ZERO, false, BigDecimal.ZERO).grossHT(),
            PurchaseLineFinancialCalculator.calculate(unitPrice, orderedQuantity, "NONE", BigDecimal.ZERO, false, BigDecimal.ZERO).netHT(),
            false,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            PurchaseLineFinancialCalculator.calculate(unitPrice, orderedQuantity, "NONE", BigDecimal.ZERO, false, BigDecimal.ZERO).totalTTC(),
            PurchaseOrderLineStatus.PENDING
        );
    }

    public PurchaseOrderLine(String productId, String unit, double orderedQuantity,
                            BigDecimal unitPrice, String discountType, BigDecimal discountValue,
                            boolean vatApplicable, BigDecimal vatRate) {
        this(
            productId,
            unit,
            orderedQuantity,
            0.0,
            unitPrice,
            discountType == null || discountType.isBlank() ? "NONE" : discountType,
            discountValue == null ? BigDecimal.ZERO : discountValue,
            PurchaseLineFinancialCalculator.calculate(
                unitPrice,
                orderedQuantity,
                discountType == null || discountType.isBlank() ? "NONE" : discountType,
                discountValue == null ? BigDecimal.ZERO : discountValue,
                vatApplicable,
                vatRate == null ? BigDecimal.ZERO : vatRate
            ).discountAmount(),
            PurchaseLineFinancialCalculator.calculate(
                unitPrice,
                orderedQuantity,
                discountType == null || discountType.isBlank() ? "NONE" : discountType,
                discountValue == null ? BigDecimal.ZERO : discountValue,
                vatApplicable,
                vatRate == null ? BigDecimal.ZERO : vatRate
            ).grossHT(),
            PurchaseLineFinancialCalculator.calculate(
                unitPrice,
                orderedQuantity,
                discountType == null || discountType.isBlank() ? "NONE" : discountType,
                discountValue == null ? BigDecimal.ZERO : discountValue,
                vatApplicable,
                vatRate == null ? BigDecimal.ZERO : vatRate
            ).netHT(),
            vatApplicable,
            vatRate == null ? BigDecimal.ZERO : vatRate,
            PurchaseLineFinancialCalculator.calculate(
                unitPrice,
                orderedQuantity,
                discountType == null || discountType.isBlank() ? "NONE" : discountType,
                discountValue == null ? BigDecimal.ZERO : discountValue,
                vatApplicable,
                vatRate == null ? BigDecimal.ZERO : vatRate
            ).vatAmount(),
            PurchaseLineFinancialCalculator.calculate(
                unitPrice,
                orderedQuantity,
                discountType == null || discountType.isBlank() ? "NONE" : discountType,
                discountValue == null ? BigDecimal.ZERO : discountValue,
                vatApplicable,
                vatRate == null ? BigDecimal.ZERO : vatRate
            ).totalTTC(),
            PurchaseOrderLineStatus.PENDING
        );
    }

    public static PurchaseOrderLine calculated(
        String productId,
        String unit,
        double orderedQuantity,
        BigDecimal unitPrice,
        String discountType,
        BigDecimal discountValue,
        boolean vatApplicable,
        BigDecimal vatRate,
        PurchaseOrderLineStatus status
    ) {
        var result = PurchaseLineFinancialCalculator.calculate(unitPrice, orderedQuantity, discountType, discountValue, vatApplicable, vatRate);
        return new PurchaseOrderLine(
            productId,
            unit,
            orderedQuantity,
            0.0,
            unitPrice,
            discountType == null || discountType.isBlank() ? "NONE" : discountType,
            discountValue == null ? BigDecimal.ZERO : discountValue,
            result.discountAmount(),
            result.grossHT(),
            result.netHT(),
            vatApplicable,
            vatRate == null ? BigDecimal.ZERO : vatRate,
            result.vatAmount(),
            result.totalTTC(),
            status == null ? PurchaseOrderLineStatus.PENDING : status
        );
    }

    public PurchaseOrderLine withReceived(double additionalQuantity) {
        double newReceived = receivedQuantity + additionalQuantity;
        if (newReceived > orderedQuantity) {
            throw new IllegalArgumentException(
                "Receipt would exceed ordered quantity: received=" + newReceived + " ordered=" + orderedQuantity);
        }
        PurchaseOrderLineStatus newStatus = newReceived >= orderedQuantity
            ? PurchaseOrderLineStatus.COMPLETE
            : PurchaseOrderLineStatus.PARTIAL;
        return new PurchaseOrderLine(
            productId,
            unit,
            orderedQuantity,
            newReceived,
            unitPrice,
            discountType,
            discountValue,
            discountAmount,
            grossHT,
            netHT,
            vatApplicable,
            vatRate,
            vatAmount,
            totalTTC,
            newStatus
        );
    }

    public BigDecimal unitPriceHT() {
        return unitPrice;
    }

    public boolean isReceivable() {
        return status != PurchaseOrderLineStatus.COMPLETE;
    }

    public double remainingQuantity() {
        return orderedQuantity - receivedQuantity;
    }
}
