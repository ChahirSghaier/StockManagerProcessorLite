package ch.sghaier.mystocky.sales.application.invoice;

import java.math.BigDecimal;

public record ApplyGlobalDiscountCommand(String invoiceId, BigDecimal amount, String actorId) {}
