package ch.sghaier.mystocky.dto.produit;

import lombok.Data;

@Data
public class StockLocationUpdateRequest {
    private String label;
    private String description;
    private Boolean active;
    private String parentCode;
    private Integer displayOrder;
}
