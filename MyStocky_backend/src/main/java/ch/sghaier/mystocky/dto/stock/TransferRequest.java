package ch.sghaier.mystocky.dto.stock;

import lombok.Data;

import java.util.List;

@Data
public class TransferRequest {
    private String fromLocationCode;
    private String toLocationCode;
    private List<TransferItemRequest> items;
    private String idempotencyKey;
}
