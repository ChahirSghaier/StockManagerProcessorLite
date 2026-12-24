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
public class ProjectionPointDTO {
    private String monthLabel;
    private BigDecimal revenueConservative;
    private BigDecimal revenueBase;
    private BigDecimal revenueOptimistic;
    private BigDecimal profitBase;
}
