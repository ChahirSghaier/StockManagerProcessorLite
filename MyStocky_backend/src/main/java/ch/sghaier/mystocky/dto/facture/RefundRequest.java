package ch.sghaier.mystocky.dto.facture;

import ch.sghaier.mystocky.entities.facture.ModePaiement;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RefundRequest {
    @NotNull(message = "Mode de paiement obligatoire")
    private ModePaiement modePaiement;

    @NotNull(message = "Montant obligatoire")
    @DecimalMin(value = "0.01", message = "Le montant doit être superieur à 0")
    private BigDecimal montant;

    private String idempotencyKey;
    private String reference;
}
