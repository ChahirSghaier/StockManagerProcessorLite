package ch.sghaier.mystocky.dto.facture;

import ch.sghaier.mystocky.entities.facture.LigneFacture;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** REST line projection retaining legacy accessors while exposing the persistent identity. */
@Getter
@NoArgsConstructor
@Setter
public class LigneFactureResponse extends LigneFacture {
    private Long lineId;
}
