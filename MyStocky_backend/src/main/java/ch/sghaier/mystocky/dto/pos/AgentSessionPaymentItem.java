package ch.sghaier.mystocky.dto.pos;

import ch.sghaier.mystocky.entities.facture.ModePaiement;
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
public class AgentSessionPaymentItem {
    private String invoiceId;
    private String numeroFacture;
    private ModePaiement modePaiement;
    private BigDecimal montant;
    private BigDecimal cumulPaye;
    private BigDecimal resteApresPaiement;
    private String reference;
    private LocalDateTime datePaiement;
}
