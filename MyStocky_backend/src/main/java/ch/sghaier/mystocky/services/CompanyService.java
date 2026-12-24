package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.dto.admin.AdminCompanyRequest;
import ch.sghaier.mystocky.dto.setup.CompanySetupResponse;
import ch.sghaier.mystocky.fiscal.currency.CurrencyDefinition;
import ch.sghaier.mystocky.fiscal.currency.CurrencyRegistry;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Transactional
@Slf4j
public class CompanyService {

    private static final Set<String> SUPPORTED_LANGUAGES = Set.of("fr", "en", "ar");

    private final JpaCompanySettingsRepository companySettingsRepository;
    private final CurrencyRegistry currencyRegistry;

    @Transactional(readOnly = true)
    public CompanySetupResponse getCompany() {
        CompanySettingsJpa company = companySettingsRepository.findAll().stream().findFirst().orElse(null);
        if (company == null) {
            return new CompanySetupResponse();
        }
        return CompanySetupResponse.builder()
                .companyName(company.getCompanyName())
                .storeName(company.getStoreName())
                .address(company.getAddress())
                .phone(company.getPhone())
                .email(company.getEmail())
                .vatRate(company.getVatRate() != null ? BigDecimal.valueOf(company.getVatRate()) : null)
                .currency(company.getCurrency())
                .currencyDecimals(company.getCurrencyDecimals())
                .country(company.getCountry())
                .fiscalCountry(company.getFiscalCountry())
                .language(company.getLanguage())
                .build();
    }

    public CompanySetupResponse updateCompany(AdminCompanyRequest request) {
        validate(request);

        CompanySettingsJpa company = companySettingsRepository.findAll().stream().findFirst()
                .orElseThrow(() -> new IllegalStateException("No company found. Run setup first."));

        company.setCompanyName(request.getCompanyName().trim());
        company.setStoreName(request.getStoreName());
        company.setAddress(request.getAddress());
        company.setPhone(request.getPhone());
        company.setEmail(request.getEmail());
        company.setCountry(request.getCountry());
        if (request.getCurrency() != null && !request.getCurrency().isBlank()) {
            CurrencyDefinition currencyDef = currencyRegistry.require(request.getCurrency());
            company.setCurrency(currencyDef.code());
            company.setCurrencyDecimals(currencyDef.decimalDigits());
        }
        company.setLanguage(request.getLanguage());
        if (request.getVatRate() != null) {
            company.setVatRate(request.getVatRate().doubleValue());
        }
        company.setUpdatedAt(LocalDateTime.now());

        companySettingsRepository.save(company);

        log.info("Company settings updated: {}", request.getCompanyName());
        return getCompany();
    }

    private void validate(AdminCompanyRequest request) {
        if (request.getCurrency() != null && !request.getCurrency().isBlank()) {
            currencyRegistry.require(request.getCurrency());
        }
        if (request.getLanguage() != null && !SUPPORTED_LANGUAGES.contains(request.getLanguage())) {
            throw new IllegalArgumentException("Unsupported language: " + request.getLanguage()
                    + ". Supported: " + String.join(", ", SUPPORTED_LANGUAGES));
        }
        if (request.getVatRate() != null) {
            double vat = request.getVatRate().doubleValue();
            if (vat < 0 || vat > 100) {
                throw new IllegalArgumentException("VAT rate must be between 0 and 100, got: " + vat);
            }
        }
    }
}
