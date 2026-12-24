package ch.sghaier.mystocky.dto.dashboard;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StockAlertItemDTO {
    private String productId;
    private String productName;
    private String sku;
    private BigDecimal currentStock;
    private BigDecimal alertThreshold;
    private String status;
    private String locationCode;
}
