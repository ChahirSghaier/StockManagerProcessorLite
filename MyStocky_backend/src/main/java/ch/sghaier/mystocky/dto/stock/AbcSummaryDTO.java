package ch.sghaier.mystocky.dto.stock;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AbcSummaryDTO {
    private long classACount;
    private long classBCount;
    private long classCCount;
    private BigDecimal classARevenue;
    private BigDecimal classBRevenue;
    private BigDecimal classCRevenue;
    private double classAPercentOfCatalog;
    private double classBPercentOfCatalog;
    private double classCPercentOfCatalog;
}
