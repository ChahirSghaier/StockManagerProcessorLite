package ch.sghaier.mystocky.dto.facture;

import ch.sghaier.mystocky.services.facture.TypeFacture;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CreateFactureRequest {

    @NotNull(message = "Type facture obligatoire")
    private TypeFacture typeFacture;

    @NotBlank(message = "Numero facture obligatoire")
    private String numeroFacture;

    private String fournisseurId;

    private String fournisseur;

    @NotNull(message = "Date emission obligatoire")
    private LocalDate dateEmission;

    private String agentId;

    @Valid
    private FacturePartyRequest vendeur;

    @Valid
    private FacturePartyRequest acheteur;

    @Valid
    private List<LigneFactureRequest> lignes;

    @PositiveOrZero(message = "Montant HT doit etre positif")
    private BigDecimal montantHT;

    @PositiveOrZero(message = "TVA doit etre positive")
    private BigDecimal tva;

    @PositiveOrZero(message = "Montant TTC doit etre positif")
    private BigDecimal montantTTC;

    /**
     * Si true, la facture est creee en statut EN_ATTENTE sans traitement/impact stock automatique.
     * Le traitement sera declenche plus tard (ex: lors du paiement / validation).
     */
    private Boolean creationEnAttente;

    private byte[] documentScanne;
}


