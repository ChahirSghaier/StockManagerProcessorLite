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
public class KpiIndicatifsDTO {
    private Double grossMarginRatePercent;
    private Integer marginValuatedCount;
    private Integer marginTotalCount;
    private Boolean marginDataPartial;
    private Double paymentRatePercent;
    private BigDecimal averageTicketTtc;
    private BigDecimal estimatedRevenueNextMonth;
    private BigDecimal estimatedProfitNextMonth;
    private Double stockCoverageDays;
    private Double demandForecastMapePercent;
    private Double demandForecastAccuracyPercent;
    private Integer demandForecastSampleSize;
}
