package ch.sghaier.mystocky.dto.produit;

import lombok.Data;

@Data
public class StockLocationCreateRequest {
    // Legacy format (deprecated — will be removed in P1.6)
    private String type;
    private String code;
    private String warehouseId;
    private String parentId;

    // New format (CreateLocationCommand)
    private String label;
    private String kind;
    private String parentCode;
}
