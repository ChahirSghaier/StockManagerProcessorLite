package ch.sghaier.mystocky.dto.produit;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;
import java.util.Map;

@Data
@Builder
public class StockLocationActiveResponse {
    private String code;
    private String label;
    private BigDecimal totalQuantity;
    private String quantitySummary;
    private Map<String, BigDecimal> quantityByBaseUnit;
    private int productCount;
    private long movementCount;
    private boolean configured;
    private boolean active;
    private String type;
    private String kind;
    private String description;
    private String parentCode;
    private int displayOrder;
    private int childrenCount;
}
