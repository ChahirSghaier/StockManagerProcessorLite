package ch.sghaier.mystocky.dto.stock;

import lombok.Data;

import java.math.BigDecimal;

@Data
public class TransferItemRequest {
    private String productId;
    private BigDecimal quantity;
}
