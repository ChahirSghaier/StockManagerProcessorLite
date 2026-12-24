package ch.sghaier.mystocky.dto.pos;

import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.services.facture.TypeFacture;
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
public class AgentSessionInvoiceItem {
    private String id;
    private String numeroFacture;
    private TypeFacture type;
    private FactureStatus statut;
    private BigDecimal montantTTC;
    private BigDecimal montantPaye;
    private BigDecimal resteAPayer;
    private LocalDateTime dateCreation;
}
