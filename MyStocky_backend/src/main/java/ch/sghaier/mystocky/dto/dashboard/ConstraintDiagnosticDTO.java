package ch.sghaier.mystocky.dto.dashboard;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ConstraintDiagnosticDTO {
    private String name;
    private BigDecimal used;
    private BigDecimal limit;
    private BigDecimal slack;
    private Double saturationPercent;
    private Boolean active;
}
