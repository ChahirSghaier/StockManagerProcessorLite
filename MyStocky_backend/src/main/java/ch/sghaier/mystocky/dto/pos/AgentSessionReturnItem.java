package ch.sghaier.mystocky.dto.pos;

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
public class AgentSessionReturnItem {
    private String invoiceId;
    private String numeroFacture;
    private String produitId;
    private String nomProduit;
    private String unite;
    private Double quantite;
    private BigDecimal montantAvoir;
    private Boolean actif;
    private LocalDateTime dateRetour;
}
