package ch.sghaier.mystocky.export.dto;

import lombok.Data;

@Data
public class ProduitSearchCriteria {

    private String categorieId;
    private Boolean actif;
    private Integer stockMin;
}
