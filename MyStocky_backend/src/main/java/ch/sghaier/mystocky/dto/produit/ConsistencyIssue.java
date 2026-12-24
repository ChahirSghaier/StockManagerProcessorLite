package ch.sghaier.mystocky.dto.produit;

import java.math.BigDecimal;

public record ConsistencyIssue(
        String type,
        String severity,
        String productId,
        String sku,
        String locationCode,
        String unit,
        String description,
        BigDecimal currentValue,
        BigDecimal expectedValue
) {
    public static ConsistencyIssue error(String type, String productId, String sku, String locationCode, String unit, String desc) {
        return new ConsistencyIssue(type, "ERROR", productId, sku, locationCode, unit, desc, null, null);
    }

    public static ConsistencyIssue error(String type, String productId, String sku, String locationCode, String unit, String desc, BigDecimal current, BigDecimal expected) {
        return new ConsistencyIssue(type, "ERROR", productId, sku, locationCode, unit, desc, current, expected);
    }

    public static ConsistencyIssue warning(String type, String productId, String sku, String locationCode, String unit, String desc) {
        return new ConsistencyIssue(type, "WARNING", productId, sku, locationCode, unit, desc, null, null);
    }

    public static ConsistencyIssue info(String type, String productId, String sku, String locationCode, String unit, String desc) {
        return new ConsistencyIssue(type, "INFO", productId, sku, locationCode, unit, desc, null, null);
    }

    public static ConsistencyIssue info(String type, String productId, String sku, String locationCode, String unit, String desc, BigDecimal current, BigDecimal expected) {
        return new ConsistencyIssue(type, "INFO", productId, sku, locationCode, unit, desc, current, expected);
    }
}
