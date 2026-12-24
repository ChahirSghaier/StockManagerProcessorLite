package ch.sghaier.mystocky.dto.facture;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AnnulationFactureRequest {

    @Size(max = 300, message = "Motif annulation trop long")
    private String motif;
}
