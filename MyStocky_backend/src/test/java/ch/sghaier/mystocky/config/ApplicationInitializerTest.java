package ch.sghaier.mystocky.config;

import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaUserRepository;
import ch.sghaier.mystocky.services.BaseUnitMigrationService;
import ch.sghaier.mystocky.services.CrmMigrationService;
import ch.sghaier.mystocky.services.DailyFactService;
import ch.sghaier.mystocky.services.DatabaseInitializationService;
import ch.sghaier.mystocky.services.LocationMergeMigrationService;
import ch.sghaier.mystocky.services.SetupStateService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import java.time.LocalDate;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ApplicationInitializerTest {

    @Test
    void startupDoesNotRunBaseUnitMigrationOrRepairHistoricalProductData() {
        DatabaseInitializationService database = mock(DatabaseInitializationService.class);
        SetupStateService setup = mock(SetupStateService.class);
        JpaUserRepository users = mock(JpaUserRepository.class);
        JpaCompanySettingsRepository companies = mock(JpaCompanySettingsRepository.class);
        DailyFactService dailyFacts = mock(DailyFactService.class);
        CrmMigrationService crmMigration = mock(CrmMigrationService.class);
        LocationMergeMigrationService locationMigration = mock(LocationMergeMigrationService.class);
        BaseUnitMigrationService baseUnitMigration = mock(BaseUnitMigrationService.class);

        AtomicReference<String> historicalAttributes =
                new AtomicReference<>("{\"unitSystem\":{\"rules\":[]}}");
        doAnswer(invocation -> {
            historicalAttributes.set("{\"unitSystem\":{\"baseUnit\":\"piece\",\"rules\":[]}}");
            return null;
        }).when(baseUnitMigration).migrateBaseUnits();

        CountDownLatch backgroundTasksCompleted = new CountDownLatch(1);
        doAnswer(invocation -> {
            backgroundTasksCompleted.countDown();
            return null;
        }).when(locationMigration).mergeDuplicateLocations();

        when(database.getDatabaseName()).thenReturn("startup-test");
        when(setup.getCurrentStep()).thenReturn(null);
        when(setup.isSetupCompleted()).thenReturn(true);
        when(users.countByRole(anyString())).thenReturn(1L);
        when(companies.count()).thenReturn(1L);

        new ApplicationContextRunner()
                .withPropertyValues("application.bootstrap.mode=SAFE")
                .withBean(DatabaseInitializationService.class, () -> database)
                .withBean(SetupStateService.class, () -> setup)
                .withBean(JpaUserRepository.class, () -> users)
                .withBean(JpaCompanySettingsRepository.class, () -> companies)
                .withBean(DailyFactService.class, () -> dailyFacts)
                .withBean(CrmMigrationService.class, () -> crmMigration)
                .withBean(LocationMergeMigrationService.class, () -> locationMigration)
                .withBean(BaseUnitMigrationService.class, () -> baseUnitMigration)
                .withBean(ApplicationInitializer.class)
                .run(context -> {
                    context.getBean(ApplicationInitializer.class).onApplicationReady();

                    assertTrue(backgroundTasksCompleted.await(5, TimeUnit.SECONDS));
                    assertEquals("{\"unitSystem\":{\"rules\":[]}}", historicalAttributes.get());
                    verifyNoInteractions(baseUnitMigration);
                    verify(dailyFacts, times(30))
                            .buildDailyFacts(org.mockito.ArgumentMatchers.any(LocalDate.class));
                });
    }
}
