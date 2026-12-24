package ch.sghaier.mystocky.inventory.domain.adjustment;

import java.math.BigDecimal;
import java.util.Objects;

public class InventoryAdjustmentPolicy {
    public Variance evaluate(BigDecimal expected, BigDecimal counted) {
        Objects.requireNonNull(expected, "expected quantity is required");
        Objects.requireNonNull(counted, "counted quantity is required");
        if (counted.signum() < 0) {
            throw new IllegalArgumentException("countedQuantity cannot be negative");
        }

        BigDecimal difference = counted.subtract(expected);
        String type = difference.signum() == 0 ? "NONE" : difference.signum() > 0 ? "SURPLUS" : "MISSING";
        return new Variance(expected, counted, difference, type);
    }

    public record Variance(BigDecimal expected, BigDecimal counted, BigDecimal difference, String type) {}
}
