package ch.sghaier.mystocky.dto.service;

import java.math.BigDecimal;
import java.time.YearMonth;

public record ServiceRevenueTrendDTO(
        YearMonth month,
        BigDecimal revenue,
        BigDecimal cost,
        BigDecimal profit,
        long executionCount
) {}
