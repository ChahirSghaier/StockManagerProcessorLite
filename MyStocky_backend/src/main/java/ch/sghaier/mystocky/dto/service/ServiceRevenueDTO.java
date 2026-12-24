package ch.sghaier.mystocky.dto.service;

import java.math.BigDecimal;

public record ServiceRevenueDTO(
        String serviceCode,
        String serviceLabel,
        long executionCount,
        BigDecimal totalRevenue,
        BigDecimal totalCost,
        BigDecimal grossProfit,
        BigDecimal grossMarginPercent,
        BigDecimal averageUnitPrice,
        long completedCount,
        long cancelledCount
) {}
