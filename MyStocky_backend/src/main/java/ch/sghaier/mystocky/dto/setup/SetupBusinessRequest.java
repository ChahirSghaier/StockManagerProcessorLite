package ch.sghaier.mystocky.dto.setup;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SetupBusinessRequest {
    @NotBlank(message = "Currency is required")
    private String currency;

    private Double defaultTaxRate;
    private String invoiceNumberingSeed;
}
