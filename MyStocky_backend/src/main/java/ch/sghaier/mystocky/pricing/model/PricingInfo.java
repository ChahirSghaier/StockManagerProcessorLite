package ch.sghaier.mystocky.pricing.model;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@AllArgsConstructor
@Builder
@NoArgsConstructor
public class PricingInfo {
    private BigDecimal prixAchat;
    private BigDecimal prixVente;
    private Boolean tvaInclusePrixAchat;
    @Builder.Default
    private Boolean tvaApplicable = Boolean.TRUE;
    private BigDecimal tauxTva;
    @Builder.Default
    private String devise = "TND";
    private LocalDateTime dateLastUpdate;
    private String taxCode;
}
