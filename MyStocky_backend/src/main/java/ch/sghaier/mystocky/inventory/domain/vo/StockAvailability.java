package ch.sghaier.mystocky.inventory.domain.vo;

import java.util.Map;

public record StockAvailability(
    String productId,
    double available,
    double reserved,
    double sellable,
    double incoming,
    Map<String, Double> perUnit
) {}
