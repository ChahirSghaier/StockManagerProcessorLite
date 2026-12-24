package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.fiscal.currency.CurrencyDefinition;
import ch.sghaier.mystocky.fiscal.currency.CurrencyRegistry;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

@Service
@RequiredArgsConstructor
public class CompanyConfigService {

    private static final String DEFAULT_CURRENCY = "TND";

    private final JpaCompanySettingsRepository companySettingsRepository;
    private final CurrencyRegistry currencyRegistry;

    public String getCurrency() {
        return companySettingsRepository.findAll().stream().findFirst()
                .map(CompanySettingsJpa::getCurrency)
                .filter(c -> c != null && !c.isBlank())
                .orElse(DEFAULT_CURRENCY);
    }

    public CurrencyDefinition getCurrencyDefinition() {
        return currencyRegistry.find(getCurrency())
                .orElseGet(() -> currencyRegistry.require(DEFAULT_CURRENCY));
    }

    public String getCurrencySymbol() {
        return getCurrencyDefinition().symbol();
    }

    public int getCurrencyDecimals() {
        return companySettingsRepository.findAll().stream().findFirst()
                .map(CompanySettingsJpa::getCurrencyDecimals)
                .filter(d -> d != null && d > 0)
                .orElseGet(() -> getCurrencyDefinition().decimalDigits());
    }

    public String formatCurrency(BigDecimal value) {
        BigDecimal safeValue = value != null ? value : BigDecimal.ZERO;
        String formatted = safeValue.setScale(getCurrencyDecimals(), RoundingMode.HALF_UP)
                .toPlainString()
                .replace(".", ",");
        return formatted + " " + getCurrency();
    }

    public String formatCurrencyShort(BigDecimal value) {
        BigDecimal safeValue = value != null ? value : BigDecimal.ZERO;
        return safeValue.setScale(getCurrencyDecimals(), RoundingMode.HALF_UP)
                .toPlainString()
                .replace(".", ",");
    }

    public ReceiptCompanyDetails getReceiptCompanyDetails() {
        List<CompanySettingsJpa> settings = companySettingsRepository.findAll();
        CompanySettingsJpa company = settings == null ? null : settings.stream().findFirst().orElse(null);
        if (company == null) {
            return new ReceiptCompanyDetails("Stock Manager Pro", null, null);
        }

        return new ReceiptCompanyDetails(
                firstNonBlank(company.getStoreName(), company.getCompanyName()),
                company.getAddress(),
                company.getPhone()
        );
    }

    private String firstNonBlank(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                return value.trim();
            }
        }
        return "Stock Manager Pro";
    }

    public record ReceiptCompanyDetails(String name, String address, String phone) {}
}
