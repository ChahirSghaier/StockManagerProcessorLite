package ch.sghaier.mystocky.entities.facture;

import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PaiementFacture {
    @JsonIgnore
    private boolean legacyFinancialSnapshot;

    @JsonIgnore
    private boolean legacyCumulativeSnapshot;

    @JsonIgnore
    private boolean legacyRemainingSnapshot;

    private String userId;
    private ModePaiement modePaiement;
    private BigDecimal montant;
    private LocalDateTime datePaiement;
    private LocalDate dateEcheance;
    private String reference;
    private BigDecimal cumulPaye;
    private BigDecimal resteApresPaiement;
    private BigDecimal montantRecu;
    private BigDecimal montantRendu;
    private String idempotencyKey;
}
