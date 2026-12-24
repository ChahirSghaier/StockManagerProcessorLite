package ch.sghaier.mystocky.entities.facture;

import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RetourFacture {
    @JsonIgnore
    private boolean legacyFinancialSnapshot;

    private String id;
    private Integer ligneIndex;
    private String stockMovementId;
    private String cancellationMovementId;
    private Boolean stockMovementApplied;
    private String produitId;
    private String serviceId;
    private String nomProduit;
    private String unite;
    private Double quantite;
    private String localisation;
    private BigDecimal prixUnitaire;
    private BigDecimal montantHtRetour;
    private BigDecimal montantTvaRetour;
    private BigDecimal montantTtcRetour;
    private Boolean tvaApplicable;
    private BigDecimal tauxTva;
    private Boolean prixTtcSaisi;
    private String avoirNumero;
    private BigDecimal montantAvoir;
    private String motif;
    private String userId;
    private LocalDateTime dateRetour;
    private Boolean actif;
    private String annuleParUserId;
    private String motifAnnulation;
    private LocalDateTime dateAnnulation;
}
