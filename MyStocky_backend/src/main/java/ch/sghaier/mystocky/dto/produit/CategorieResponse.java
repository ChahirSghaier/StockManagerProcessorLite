package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Response catégorie
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CategorieResponse implements Serializable {
    private static final long serialVersionUID = 1L;

    @JsonProperty("id")
    private String id;

    @JsonProperty("nom")
    private String nom;

    @JsonProperty("description")
    private String description;

    @JsonProperty("icon")
    private String icon;


    @JsonProperty("nombreProduits")
    private Integer nombreProduits;

    @JsonProperty("valeurStockTotal")
    private BigDecimal valeurStockTotal;

    @JsonProperty("valeurCommercialeTotal")
    private BigDecimal valeurCommercialeTotal;

    @JsonProperty("dateCreation")
    private LocalDateTime dateCreation;

    @JsonProperty("dateModification")
    private LocalDateTime dateModification;
}
