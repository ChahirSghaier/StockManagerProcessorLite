package ch.sghaier.mystocky.dto.produit;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CommercialUnitPriceResponse {
    private String unit;
    private String label;
    private BigDecimal factorToBase;
    private BigDecimal amount;
}
