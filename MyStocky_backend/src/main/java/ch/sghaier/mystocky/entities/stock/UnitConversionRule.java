package ch.sghaier.mystocky.entities.stock;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UnitConversionRule {
    private String fromUnit;
    private String toUnit;
    private BigDecimal factor;
}
