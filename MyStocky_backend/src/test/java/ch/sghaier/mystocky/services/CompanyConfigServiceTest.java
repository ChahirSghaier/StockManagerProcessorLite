package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.fiscal.currency.CurrencyRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("S20.1-C: CompanyConfigService Currency & Dynamic Format Tests")
class CompanyConfigServiceTest {

    @Mock
    private JpaCompanySettingsRepository companySettingsRepository;

    private CurrencyRegistry currencyRegistry;
    private CompanyConfigService companyConfigService;

    @BeforeEach
    void setUp() {
        currencyRegistry = new CurrencyRegistry();
        companyConfigService = new CompanyConfigService(companySettingsRepository, currencyRegistry);
    }

    @Test
    @DisplayName("Should format TND currency with 3 decimals and DT symbol/TND code")
    void shouldFormatTndWithThreeDecimals() {
        CompanySettingsJpa settings = new CompanySettingsJpa();
        settings.setCurrency("TND");
        settings.setCurrencyDecimals(3);
        when(companySettingsRepository.findAll()).thenReturn(List.of(settings));

        assertEquals("TND", companyConfigService.getCurrency());
        assertEquals(3, companyConfigService.getCurrencyDecimals());
        assertEquals("DT", companyConfigService.getCurrencySymbol());

        String formatted = companyConfigService.formatCurrency(new BigDecimal("123.456"));
        assertEquals("123,456 TND", formatted);

        String shortFormatted = companyConfigService.formatCurrencyShort(new BigDecimal("123.456"));
        assertEquals("123,456", shortFormatted);

        // Null value handling with 3 decimals
        String nullFormatted = companyConfigService.formatCurrency(null);
        assertEquals("0,000 TND", nullFormatted);
    }

    @Test
    @DisplayName("Should format EUR currency with 2 decimals")
    void shouldFormatEurWithTwoDecimals() {
        CompanySettingsJpa settings = new CompanySettingsJpa();
        settings.setCurrency("EUR");
        settings.setCurrencyDecimals(2);
        when(companySettingsRepository.findAll()).thenReturn(List.of(settings));

        assertEquals("EUR", companyConfigService.getCurrency());
        assertEquals(2, companyConfigService.getCurrencyDecimals());
        assertEquals("€", companyConfigService.getCurrencySymbol());

        String formatted = companyConfigService.formatCurrency(new BigDecimal("49.9"));
        assertEquals("49,90 EUR", formatted);

        String nullFormatted = companyConfigService.formatCurrency(null);
        assertEquals("0,00 EUR", nullFormatted);
    }

    @Test
    @DisplayName("Should fallback to TND defaults when company settings is empty")
    void shouldFallbackToTndWhenEmpty() {
        when(companySettingsRepository.findAll()).thenReturn(List.of());

        assertEquals("TND", companyConfigService.getCurrency());
        assertEquals(3, companyConfigService.getCurrencyDecimals());
        assertEquals("DT", companyConfigService.getCurrencySymbol());
        assertEquals("0,000 TND", companyConfigService.formatCurrency(null));
    }
}
