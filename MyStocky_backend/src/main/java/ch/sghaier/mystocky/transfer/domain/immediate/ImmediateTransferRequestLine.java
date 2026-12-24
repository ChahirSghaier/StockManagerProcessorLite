package ch.sghaier.mystocky.transfer.domain.immediate;

import java.math.BigDecimal;

public record ImmediateTransferRequestLine(String productId, BigDecimal quantity) {}
