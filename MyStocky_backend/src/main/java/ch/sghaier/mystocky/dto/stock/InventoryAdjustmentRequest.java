package ch.sghaier.mystocky.dto.stock;

import lombok.Data;

import java.util.List;

@Data
public class InventoryAdjustmentRequest {
    private String locationId;
    private String idempotencyKey;
    private List<InventoryAdjustmentItem> items;
}
