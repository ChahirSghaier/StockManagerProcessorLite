package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.arbitration.setup.SetupIntentFactory;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaSetupEventLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaUserRepository;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.services.produit.StockLocationAdminService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SetupBootstrapServiceTest {

    @Mock
    private SetupStateService setupStateService;
    @Mock
    private JpaCompanySettingsRepository companySetupRepository;
    @Mock
    private JpaUserRepository userRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private AuditService auditService;
    @Mock
    private StockLocationAdminService stockLocationAdminService;
    @Mock
    private SystemConfigService systemConfigService;
    @Mock
    private SetupStepValidator stepValidator;
    @Mock
    private JpaSetupEventLogRepository eventLogRepository;
    @Mock
    private JpaStockLocationRepository stockLocationRepository;
    @Mock
    private LocationFactory locationFactory;
    @Mock
    private SetupIntentFactory setupIntentFactory;
    @Mock
    private IntentLogService intentLogService;
    @Mock
    private EntityManager entityManager;

    @InjectMocks
    private SetupBootstrapService setupBootstrapService;

    @Test
    void ensureDefaultLocationsShouldCreateStoreAndHomeWhenMissing() {
        when(stockLocationRepository.findByCode("MAGASIN")).thenReturn(Optional.empty());
        StockLocationJpa createdMagasin = new StockLocationJpa();
        createdMagasin.setCode("MAGASIN");
        when(locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN")).thenReturn(createdMagasin);

        when(stockLocationRepository.findByCode("DOMICILE")).thenReturn(Optional.empty());
        StockLocationJpa createdDomicile = new StockLocationJpa();
        createdDomicile.setCode("DOMICILE");
        when(locationFactory.createSystemRoot(LocationType.HOME, "DOMICILE")).thenReturn(createdDomicile);

        setupBootstrapService.ensureDefaultLocations();

        verify(stockLocationRepository).save(createdMagasin);
        verify(stockLocationRepository).save(createdDomicile);
    }

    @Test
    void ensureDefaultLocationsShouldNormalizeLegacyInactiveCustomRow() {
        StockLocationJpa legacyMagasin = new StockLocationJpa();
        legacyMagasin.setCode("MAGASIN");
        legacyMagasin.setType(LocationType.CUSTOM);
        legacyMagasin.setKind(LocationKind.STORAGE_AREA);
        legacyMagasin.setActive(false);
        when(stockLocationRepository.findByCode("MAGASIN")).thenReturn(Optional.of(legacyMagasin));

        StockLocationJpa legacyDomicile = new StockLocationJpa();
        legacyDomicile.setCode("DOMICILE");
        legacyDomicile.setType(LocationType.CUSTOM);
        legacyDomicile.setKind(LocationKind.STORAGE_AREA);
        legacyDomicile.setActive(false);
        when(stockLocationRepository.findByCode("DOMICILE")).thenReturn(Optional.of(legacyDomicile));

        setupBootstrapService.ensureDefaultLocations();

        assertEquals(LocationType.STORE, legacyMagasin.getType());
        assertEquals(LocationKind.ROOT, legacyMagasin.getKind());
        assertTrue(legacyMagasin.getActive());
        verify(stockLocationRepository).save(legacyMagasin);

        assertEquals(LocationType.HOME, legacyDomicile.getType());
        assertEquals(LocationKind.ROOT, legacyDomicile.getKind());
        assertTrue(legacyDomicile.getActive());
        verify(stockLocationRepository).save(legacyDomicile);
    }

    @Test
    void ensureDefaultLocationsShouldKeepValidStoreAndHomeUntouched() {
        StockLocationJpa validMagasin = new StockLocationJpa();
        validMagasin.setCode("MAGASIN");
        validMagasin.setType(LocationType.STORE);
        validMagasin.setKind(LocationKind.ROOT);
        validMagasin.setActive(true);
        when(stockLocationRepository.findByCode("MAGASIN")).thenReturn(Optional.of(validMagasin));

        StockLocationJpa validDomicile = new StockLocationJpa();
        validDomicile.setCode("DOMICILE");
        validDomicile.setType(LocationType.HOME);
        validDomicile.setKind(LocationKind.ROOT);
        validDomicile.setActive(true);
        when(stockLocationRepository.findByCode("DOMICILE")).thenReturn(Optional.of(validDomicile));

        setupBootstrapService.ensureDefaultLocations();

        verify(stockLocationRepository, never()).save(any());
    }

    @Test
    void ensureDefaultLocationsShouldBeIdempotentAcrossRepeatedInvocations() {
        StockLocationJpa validMagasin = new StockLocationJpa();
        validMagasin.setCode("MAGASIN");
        validMagasin.setType(LocationType.STORE);
        validMagasin.setKind(LocationKind.ROOT);
        validMagasin.setActive(true);
        when(stockLocationRepository.findByCode("MAGASIN")).thenReturn(Optional.of(validMagasin));

        StockLocationJpa validDomicile = new StockLocationJpa();
        validDomicile.setCode("DOMICILE");
        validDomicile.setType(LocationType.HOME);
        validDomicile.setKind(LocationKind.ROOT);
        validDomicile.setActive(true);
        when(stockLocationRepository.findByCode("DOMICILE")).thenReturn(Optional.of(validDomicile));

        setupBootstrapService.ensureDefaultLocations();
        setupBootstrapService.ensureDefaultLocations();

        verify(stockLocationRepository, never()).save(any());
    }
}
