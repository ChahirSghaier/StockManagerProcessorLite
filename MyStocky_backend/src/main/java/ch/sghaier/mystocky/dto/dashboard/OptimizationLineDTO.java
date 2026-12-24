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
public class OptimizationLineDTO {
    private String produitId;
    private String sku;
    private String nomProduit;
    private BigDecimal unitMargin;
    private BigDecimal stockDisponible;
    private BigDecimal demandeEstimee;
    private BigDecimal quantiteOptimale;
    private BigDecimal expectedProfit;
}
