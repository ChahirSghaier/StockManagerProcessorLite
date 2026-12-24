package ch.sghaier.mystocky.dto.facture;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

@Data
@NoArgsConstructor
public class PaiementFactureBatchRequest implements Serializable {
    private static final long serialVersionUID = 1L;

    @NotEmpty(message = "Liste des paiements obligatoire")
    @Size(max = 12, message = "Maximum 12 reglements par validation POS")
    private List<@Valid PaiementFactureRequest> paiements = new ArrayList<>();

    public PaiementFactureBatchRequest(List<PaiementFactureRequest> paiements) {
        this.paiements = paiements;
    }
}
