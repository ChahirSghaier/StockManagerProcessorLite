package ch.sghaier.mystocky.dto.facture;

import lombok.Data;

import java.time.LocalDate;
import java.util.List;

@Data
public class CreateFactureAgentRequest {

    private String numeroFacture;
    private String fournisseur;
    private LocalDate dateEmission;
    private Boolean tvaIncluse;
    private Double tauxTva;

    private List<LigneFactureRequest> lignes;

    public boolean isAvecTVA() {
     return  tvaIncluse;
    }

    public Double getTauxTva() {
        return this.tauxTva;
    }
}
