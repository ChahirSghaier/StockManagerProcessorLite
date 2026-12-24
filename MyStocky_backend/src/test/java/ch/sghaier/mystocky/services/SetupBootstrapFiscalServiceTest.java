package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.arbitration.setup.SetupIntentFactory;
import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaSetupEventLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaUserRepository;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.dto.setup.CompanySetupResponse;
import ch.sghaier.mystocky.dto.setup.SetupBusinessRequest;
import ch.sghaier.mystocky.dto.setup.SetupCompanyRequest;
import ch.sghaier.mystocky.dto.setup.SetupStatusResponse;
import ch.sghaier.mystocky.entities.config.SetupStep;
import ch.sghaier.mystocky.entities.config.SystemConfigKey;
import ch.sghaier.mystocky.exception.BusinessException;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry;
import ch.sghaier.mystocky.services.produit.StockLocationAdminService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SetupBootstrapFiscalServiceTest {

    private FiscalLocalizationRegistry fiscalLocalizationRegistry;

    @Mock private SetupStateService setupStateService;
    @Mock private JpaCompanySettingsRepository companySetupRepository;
    @Mock private JpaUserRepository userRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private AuditService auditService;
    @Mock private StockLocationAdminService stockLocationAdminService;
    @Mock private SystemConfigService systemConfigService;
    @Mock private SetupStepValidator stepValidator;
    @Mock private JpaSetupEventLogRepository eventLogRepository;
    @Mock private JpaStockLocationRepository stockLocationRepository;
    @Mock private LocationFactory locationFactory;
    @Mock private SetupIntentFactory setupIntentFactory;
    @Mock private IntentLogService intentLogService;
    @Mock private EntityManager entityManager;

    private SetupBootstrapService setupBootstrapService;

    @BeforeEach
    void setUp() {
        fiscalLocalizationRegistry = new FiscalLocalizationRegistry();
        setupBootstrapService = new SetupBootstrapService(
                fiscalLocalizationRegistry,
                setupStateService,
                companySetupRepository,
                userRepository,
                passwordEncoder,
                auditService,
                stockLocationAdminService,
                systemConfigService,
                stepValidator,
                eventLogRepository,
                stockLocationRepository,
                locationFactory,
                setupIntentFactory,
                intentLogService,
                entityManager
        );
    }

    @Test
    @DisplayName("Setup with fiscalCountry = 'FR' (PLANNED) is rejected BEFORE any persistence write")
    void executeCompanyStepRejectsPlannedCountryBeforePersistence() {
        when(setupStateService.getCurrentStep()).thenReturn(SetupStep.PENDING);

        SetupCompanyRequest request = SetupCompanyRequest.builder()
                .companyName("Ma Société FR")
                .fiscalCountry("FR")
                .country("FR")
                .language("fr")
                .build();

        BusinessException ex = assertThrows(BusinessException.class, () ->
                setupBootstrapService.executeCompanyStep(request));

        assertTrue(ex.getMessage().contains("n'est pas encore activée"));
        // Guarantee: repository save is NEVER called when resolution fails!
        verify(companySetupRepository, never()).save(any());
        verify(entityManager, never()).flush();
    }

    @Test
    @DisplayName("Setup with fiscalCountry = 'XX' (UNKNOWN) is rejected BEFORE any persistence write")
    void executeCompanyStepRejectsUnknownCountryBeforePersistence() {
        when(setupStateService.getCurrentStep()).thenReturn(SetupStep.PENDING);

        SetupCompanyRequest request = SetupCompanyRequest.builder()
                .companyName("Ma Société XX")
                .fiscalCountry("XX")
                .build();

        BusinessException ex = assertThrows(BusinessException.class, () ->
                setupBootstrapService.executeCompanyStep(request));

        assertTrue(ex.getMessage().contains("non supportée"));
        verify(companySetupRepository, never()).save(any());
        verify(entityManager, never()).flush();
    }

    @Test
    @DisplayName("Setup with fiscalCountry = 'TN' applies authoritative financial configuration")
    void executeCompanyStepAppliesAuthoritativeTunisiaConfig() {
        when(setupStateService.getCurrentStep()).thenReturn(SetupStep.PENDING);
        when(companySetupRepository.findAll()).thenReturn(List.of());

        SetupCompanyRequest request = SetupCompanyRequest.builder()
                .companyName("Boutique Centrale")
                .storeName("Magasin Tunis")
                .address("Avenue Habib Bourguiba")
                .phone("+216 71 000 000")
                .fiscalCountry("TN")
                .country("TN")
                .language("fr")
                .build();

        SetupStatusResponse response = setupBootstrapService.executeCompanyStep(request);

        ArgumentCaptor<CompanySettingsJpa> captor = ArgumentCaptor.forClass(CompanySettingsJpa.class);
        verify(companySetupRepository).save(captor.capture());

        CompanySettingsJpa saved = captor.getValue();
        assertEquals("Boutique Centrale", saved.getCompanyName());
        assertEquals("TN", saved.getFiscalCountry());
        assertEquals("TN", saved.getCountry());
        assertEquals("TND", saved.getCurrency());
        assertEquals(3, saved.getCurrencyDecimals());
        assertEquals(0.19, saved.getVatRate(), 0.0001);

        // Verify duplicate write to systemConfigService is eliminated
        verify(systemConfigService, never()).saveConfig(eq(SystemConfigKey.CURRENCY), any());
        verify(setupStateService).advanceStep();
    }

    @Test
    @DisplayName("Backward-compatibility fallback: resolves fiscalCountry from country if fiscalCountry is omitted")
    void executeCompanyStepFallbackToCountryWhenFiscalCountryOmitted() {
        when(setupStateService.getCurrentStep()).thenReturn(SetupStep.PENDING);
        when(companySetupRepository.findAll()).thenReturn(List.of());

        SetupCompanyRequest request = SetupCompanyRequest.builder()
                .companyName("Boutique Legacy")
                .country("TN") // fiscalCountry is null
                .build();

        setupBootstrapService.executeCompanyStep(request);

        ArgumentCaptor<CompanySettingsJpa> captor = ArgumentCaptor.forClass(CompanySettingsJpa.class);
        verify(companySetupRepository).save(captor.capture());
        assertEquals("TN", captor.getValue().getFiscalCountry());
        assertEquals("TND", captor.getValue().getCurrency());
    }

    @Test
    @DisplayName("Idempotence: repeated identical company step does NOT update updatedAt timestamp")
    void executeCompanyStepIdempotencePreservesUpdatedAt() {
        when(setupStateService.getCurrentStep()).thenReturn(SetupStep.PENDING);

        LocalDateTime initialUpdated = LocalDateTime.of(2026, 1, 15, 10, 0, 0);
        LocalDateTime initialCreated = LocalDateTime.of(2026, 1, 15, 9, 0, 0);

        CompanySettingsJpa existing = new CompanySettingsJpa();
        existing.setId("comp-1");
        existing.setCompanyName("Boutique Centrale");
        existing.setStoreName("Magasin Tunis");
        existing.setAddress("Avenue Habib Bourguiba");
        existing.setPhone("+216 71 000 000");
        existing.setCountry("TN");
        existing.setFiscalCountry("TN");
        existing.setCurrency("TND");
        existing.setCurrencyDecimals(3);
        existing.setVatRate(0.19);
        existing.setLanguage("fr");
        existing.setCreatedAt(initialCreated);
        existing.setUpdatedAt(initialUpdated);

        when(companySetupRepository.findAll()).thenReturn(List.of(existing));

        SetupCompanyRequest identicalRequest = SetupCompanyRequest.builder()
                .companyName("Boutique Centrale")
                .storeName("Magasin Tunis")
                .address("Avenue Habib Bourguiba")
                .phone("+216 71 000 000")
                .country("TN")
                .fiscalCountry("TN")
                .language("fr")
                .build();

        setupBootstrapService.executeCompanyStep(identicalRequest);

        ArgumentCaptor<CompanySettingsJpa> captor = ArgumentCaptor.forClass(CompanySettingsJpa.class);
        verify(companySetupRepository).save(captor.capture());

        CompanySettingsJpa saved = captor.getValue();
        // Invariant: updatedAt is NOT mutated on identical replays
        assertEquals(initialUpdated, saved.getUpdatedAt(), "updatedAt must remain identical when no business values change");
    }

    @Test
    @DisplayName("Idempotence: company step with modified storeName DOES update updatedAt timestamp")
    void executeCompanyStepMutatingStoreNameUpdatesUpdatedAt() {
        when(setupStateService.getCurrentStep()).thenReturn(SetupStep.PENDING);

        LocalDateTime initialUpdated = LocalDateTime.of(2026, 1, 15, 10, 0, 0);

        CompanySettingsJpa existing = new CompanySettingsJpa();
        existing.setId("comp-1");
        existing.setCompanyName("Boutique Centrale");
        existing.setStoreName("Ancien Nom");
        existing.setCountry("TN");
        existing.setFiscalCountry("TN");
        existing.setCurrency("TND");
        existing.setCurrencyDecimals(3);
        existing.setVatRate(0.19);
        existing.setLanguage("fr");
        existing.setCreatedAt(initialUpdated);
        existing.setUpdatedAt(initialUpdated);

        when(companySetupRepository.findAll()).thenReturn(List.of(existing));

        SetupCompanyRequest modifiedRequest = SetupCompanyRequest.builder()
                .companyName("Boutique Centrale")
                .storeName("Nouveau Nom")
                .country("TN")
                .fiscalCountry("TN")
                .language("fr")
                .build();

        setupBootstrapService.executeCompanyStep(modifiedRequest);

        ArgumentCaptor<CompanySettingsJpa> captor = ArgumentCaptor.forClass(CompanySettingsJpa.class);
        verify(companySetupRepository).save(captor.capture());

        CompanySettingsJpa saved = captor.getValue();
        assertEquals("Nouveau Nom", saved.getStoreName());
        assertNotEquals(initialUpdated, saved.getUpdatedAt(), "updatedAt must be refreshed when a business field changes");
    }

    @Test
    @DisplayName("executeBusinessStep does NOT write CURRENCY or DEFAULT_TAX_RATE to system_config")
    void executeBusinessStepSuppressesDuplicateFinancialWrites() {
        when(setupStateService.getCurrentStep()).thenReturn(SetupStep.LOCATION);

        SetupBusinessRequest request = new SetupBusinessRequest("TND", 0.19, "INV-2026-001");

        setupBootstrapService.executeBusinessStep(request);

        verify(systemConfigService, never()).saveConfig(eq(SystemConfigKey.CURRENCY), any());
        verify(systemConfigService, never()).saveConfig(eq(SystemConfigKey.DEFAULT_TAX_RATE), any());
        verify(systemConfigService).saveConfig(eq(SystemConfigKey.INVOICE_NUMBERING_SEED), eq("INV-2026-001"));
        verify(setupStateService).advanceStep();
    }

    @Test
    @DisplayName("getCompany() returns fiscalCountry and FISCAL_LOCALIZATION source")
    void getCompanyReturnsFiscalMetadata() {
        CompanySettingsJpa company = new CompanySettingsJpa();
        company.setCompanyName("Boutique Test");
        company.setCountry("TN");
        company.setFiscalCountry("TN");
        company.setCurrency("TND");
        company.setCurrencyDecimals(3);
        company.setVatRate(0.19);
        company.setLanguage("fr");

        when(companySetupRepository.findAll()).thenReturn(List.of(company));

        CompanySetupResponse response = setupBootstrapService.getCompany();
        assertEquals("TN", response.getFiscalCountry());
        assertEquals("TN", response.getCountry());
        assertEquals("TND", response.getCurrency());
        assertEquals(3, response.getCurrencyDecimals());
        assertEquals(new BigDecimal("0.19"), response.getVatRate());
        assertEquals("FISCAL_LOCALIZATION", response.getConfigurationSource());
    }
}
