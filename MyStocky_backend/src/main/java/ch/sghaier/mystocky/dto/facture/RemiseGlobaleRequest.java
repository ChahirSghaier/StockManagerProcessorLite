package ch.sghaier.mystocky.dto.facture;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class RemiseGlobaleRequest {

    @NotNull
    @DecimalMin(value = "0.000", inclusive = true)
    private BigDecimal remiseGlobale;
}
