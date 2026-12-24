package ch.sghaier.mystocky.dto.facture;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RetourFactureRequest {

    @NotBlank(message = "Produit obligatoire")
    private String produitId;

    @NotBlank(message = "Unite obligatoire")
    private String unite;

    @NotNull(message = "Quantite obligatoire")
    @Positive(message = "Quantite retour doit etre strictement positive")
    private Double quantite;

    @Min(value = 0, message = "ligneIndex invalide")
    private Integer ligneIndex;

    @Size(max = 80, message = "Localisation retour trop longue")
    private String localisation;

    @Size(max = 300, message = "Motif retour trop long")
    private String motif;

    @Size(max = 100, message = "Clé d'idempotence trop longue")
    private String idempotencyKey;
}
