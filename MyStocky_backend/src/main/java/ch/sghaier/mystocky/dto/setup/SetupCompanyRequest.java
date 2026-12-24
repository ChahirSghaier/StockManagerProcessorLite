package ch.sghaier.mystocky.dto.setup;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SetupCompanyRequest {

    @NotBlank(message = "companyName is required")
    @Size(min = 2, max = 120)
    private String companyName;

    private String storeName;
    private String address;
    private String phone;
    private String country;
    private String fiscalCountry;
    private String currency;
    private String language;
    private BigDecimal vatRate;

    public String resolveFiscalCountry() {
        if (fiscalCountry != null && !fiscalCountry.isBlank()) {
            return fiscalCountry.trim();
        }
        // Migration compatibility fallback only:
        if (country != null && !country.isBlank()) {
            return country.trim();
        }
        return null;
    }
}
