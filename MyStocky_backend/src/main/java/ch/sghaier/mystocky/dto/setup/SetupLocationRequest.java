package ch.sghaier.mystocky.dto.setup;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SetupLocationRequest {

    @NotBlank(message = "locationType is required")
    private String locationType;

    private String customLabel;

    /** Label d'affichage du MAGASIN (défaut : nom de l'entreprise côté frontend). */
    private String storeName;

    /** Labels des rayons (DEPARTMENT) à créer sous MAGASIN — le code/kind sont décidés par le domaine. */
    private List<String> aisles;
}
