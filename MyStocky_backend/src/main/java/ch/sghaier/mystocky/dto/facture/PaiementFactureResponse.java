package ch.sghaier.mystocky.dto.facture;

import ch.sghaier.mystocky.entities.facture.ModePaiement;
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
public class PaiementFactureResponse {
    private String userId;
    private ModePaiement modePaiement;
    private BigDecimal montant;
    private LocalDateTime datePaiement;
    private LocalDate dateEcheance;
    private String reference;
    private BigDecimal cumulPaye;
    private BigDecimal resteApresPaiement;
}
