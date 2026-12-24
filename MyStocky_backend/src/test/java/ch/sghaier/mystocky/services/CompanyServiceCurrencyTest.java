package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.dto.admin.AdminCompanyRequest;
import ch.sghaier.mystocky.dto.setup.CompanySetupResponse;
import ch.sghaier.mystocky.fiscal.currency.CurrencyNotFoundException;
import ch.sghaier.mystocky.fiscal.currency.CurrencyRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("S20.1-C: CompanyService Currency Integration & Clean Authority Tests")
class CompanyServiceCurrencyTest {

    @Mock
    private JpaCompanySettingsRepository companySettingsRepository;

    private CurrencyRegistry currencyRegistry;
    private CompanyService companyService;

    @BeforeEach
    void setUp() {
        currencyRegistry = new CurrencyRegistry();
        companyService = new CompanyService(companySettingsRepository, currencyRegistry);
    }

    @Test
    @DisplayName("Should successfully update company with valid currency from CurrencyRegistry")
    void shouldUpdateCompanyWithValidCurrency() {
        CompanySettingsJpa existing = new CompanySettingsJpa();
        existing.setId("comp-1");
        existing.setCompanyName("Digilution");
        existing.setCurrency("TND");
        existing.setCurrencyDecimals(3);
        existing.setFiscalCountry("TN");

        when(companySettingsRepository.findAll()).thenReturn(List.of(existing));

        AdminCompanyRequest request = AdminCompanyRequest.builder()
                .companyName("Digilution SARL")
                .currency("EUR")
                .country("FR")
                .language("fr")
                .vatRate(BigDecimal.valueOf(20.0))
                .build();

        CompanySetupResponse response = companyService.updateCompany(request);

        ArgumentCaptor<CompanySettingsJpa> captor = ArgumentCaptor.forClass(CompanySettingsJpa.class);
        verify(companySettingsRepository).save(captor.capture());

        CompanySettingsJpa saved = captor.getValue();
        assertEquals("EUR", saved.getCurrency());
        assertEquals(2, saved.getCurrencyDecimals());
        assertEquals("Digilution SARL", saved.getCompanyName());

        assertEquals("EUR", response.getCurrency());
        assertEquals(2, response.getCurrencyDecimals());
        assertEquals("TN", response.getFiscalCountry());
    }

    @Test
    @DisplayName("Should reject update with unknown currency via CurrencyNotFoundException without saving")
    void shouldRejectUnknownCurrency() {
        AdminCompanyRequest request = AdminCompanyRequest.builder()
                .companyName("Digilution")
                .currency("UNKNOWN_CURRENCY")
                .language("fr")
                .build();

        CurrencyNotFoundException ex = assertThrows(
                CurrencyNotFoundException.class,
                () -> companyService.updateCompany(request)
        );

        assertEquals("UNKNOWN_CURRENCY", ex.getCurrencyCode());
        verify(companySettingsRepository, never()).save(any());
    }

    @Test
    @DisplayName("Should populate currency metadata correctly on getCompany")
    void shouldReturnCompanyWithFiscalCountryAndCurrencyDecimals() {
        CompanySettingsJpa existing = new CompanySettingsJpa();
        existing.setId("comp-1");
        existing.setCompanyName("Ma Boutique");
        existing.setCurrency("TND");
        existing.setCurrencyDecimals(3);
        existing.setCountry("TN");
        existing.setFiscalCountry("TN");

        when(companySettingsRepository.findAll()).thenReturn(List.of(existing));

        CompanySetupResponse response = companyService.getCompany();

        assertNotNull(response);
        assertEquals("TND", response.getCurrency());
        assertEquals(3, response.getCurrencyDecimals());
        assertEquals("TN", response.getFiscalCountry());
        assertEquals("TN", response.getCountry());
    }
}
