package ch.sghaier.mystocky.sales.api;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record InvoiceFinancialCorrection(
        String id,
        String invoiceId,
        BigDecimal amountBefore,
        BigDecimal amountAfter,
        BigDecimal paidAmountAtCorrection,
        BigDecimal balanceBefore,
        BigDecimal balanceAfter,
        String actorId,
        String reason,
        LocalDateTime createdAt
) {}
