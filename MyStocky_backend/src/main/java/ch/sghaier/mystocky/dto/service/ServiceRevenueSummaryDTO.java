package ch.sghaier.mystocky.dto.service;

import java.math.BigDecimal;
import java.util.List;

public record ServiceRevenueSummaryDTO(
        BigDecimal totalRevenue,
        BigDecimal totalCost,
        BigDecimal totalGrossProfit,
        BigDecimal averageGrossMarginPercent,
        long totalExecutions,
        List<ServiceRevenueDTO> services
) {}
