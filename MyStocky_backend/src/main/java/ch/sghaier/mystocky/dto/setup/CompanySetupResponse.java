package ch.sghaier.mystocky.dto.setup;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CompanySetupResponse {
    private String companyName;
    private String storeName;
    private String address;
    private String phone;
    private String email;
    private BigDecimal vatRate;
    private String currency;
    private Integer currencyDecimals;
    private String country;
    private String fiscalCountry;
    private String language;
    private String configurationSource;
}
