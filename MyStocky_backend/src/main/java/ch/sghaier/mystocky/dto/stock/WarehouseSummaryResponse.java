package ch.sghaier.mystocky.dto.stock;

import lombok.Builder;
import lombok.Data;

import java.util.List;

@Data
@Builder
public class WarehouseSummaryResponse {
    private String warehouse;
    private String label;
    private List<WarehouseLocationLine> locations;
}
