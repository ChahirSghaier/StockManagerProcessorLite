package ch.sghaier.mystocky.entities.facture;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FactureParty {
    private String nom;
    private String adresse;
    private String matriculeFiscal;
    private Long customerId;
}
