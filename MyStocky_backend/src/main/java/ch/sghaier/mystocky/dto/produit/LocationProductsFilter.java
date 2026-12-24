package ch.sghaier.mystocky.dto.produit;

import lombok.Data;
import java.math.BigDecimal;

/**
 * Filter criteria for querying stock balances by location.
 */
@Data
public class LocationProductsFilter {
    private String sku;
    private String categorie;
    private BigDecimal minQuantity;
}
