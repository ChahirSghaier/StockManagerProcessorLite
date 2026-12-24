package ch.sghaier.mystocky.dto.setup;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SetupStatusResponse {
    private BootstrapState state;
    private boolean setupRequired;
    private boolean adminExists;
    private boolean completed;
    private String step;
    private String country;
    private String fiscalCountry;
    private String currency;
    private Integer currencyDecimals;
    private java.math.BigDecimal defaultTaxRate;
    private String fiscalLocalization;
    private String configurationSource;
}
