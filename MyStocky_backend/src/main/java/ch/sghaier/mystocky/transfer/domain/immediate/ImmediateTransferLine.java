package ch.sghaier.mystocky.transfer.domain.immediate;

import java.math.BigDecimal;

public record ImmediateTransferLine(String productId, String sku, String productName,
                                    BigDecimal quantity, String unit) {}
