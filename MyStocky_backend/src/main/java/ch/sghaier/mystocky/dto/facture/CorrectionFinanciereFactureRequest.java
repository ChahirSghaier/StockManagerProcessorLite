package ch.sghaier.mystocky.dto.facture;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class CorrectionFinanciereFactureRequest {
    @NotNull
    @DecimalMin(value = "0.001")
    private BigDecimal montantNetCorrige;

    @NotBlank
    @Size(max = 1000)
    private String motif;
}
