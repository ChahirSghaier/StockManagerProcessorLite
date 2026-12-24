package ch.sghaier.mystocky.dto.facture;

import ch.sghaier.mystocky.entities.facture.ModePaiement;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.LocalDate;

@Data
@NoArgsConstructor
public class PaiementFactureRequest implements Serializable {
    private static final long serialVersionUID = 1L;

    @NotNull
    private ModePaiement modePaiement;

    @NotNull
    @DecimalMin(value = "0.01", message = "Montant doit etre strictement positif")
    private BigDecimal montant;

    @Size(max = 120, message = "Reference paiement trop longue")
    private String reference;

    @Size(max = 64, message = "Idempotency key trop longue")
    private String idempotencyKey;

    private LocalDate dateEcheance;

    public PaiementFactureRequest(ModePaiement modePaiement, BigDecimal montant) {
        this.modePaiement = modePaiement;
        this.montant = montant;
    }

    public PaiementFactureRequest(
            ModePaiement modePaiement,
            BigDecimal montant,
            String reference,
            LocalDate dateEcheance
    ) {
        this.modePaiement = modePaiement;
        this.montant = montant;
        this.reference = reference;
        this.dateEcheance = dateEcheance;
    }
}
