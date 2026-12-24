package ch.sghaier.mystocky.dto.stock;

import lombok.Builder;
import lombok.Data;

import java.util.List;

@Data
@Builder
public class InventoryAdjustmentResponse {
    private String adjustmentId;
    private String locationId;
    private List<InventoryAdjustmentLineResponse> lines;
}
