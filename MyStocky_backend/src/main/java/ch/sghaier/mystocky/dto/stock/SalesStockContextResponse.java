package ch.sghaier.mystocky.dto.stock;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class SalesStockContextResponse {
    private String locationId;
    private String locationCode;
    private String label;
}
