package ch.sghaier.mystocky.dto.facture;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FacturePartyRequest {
    private String nom;
    private String adresse;
    private String matriculeFiscal;
    private Long customerId;
}
