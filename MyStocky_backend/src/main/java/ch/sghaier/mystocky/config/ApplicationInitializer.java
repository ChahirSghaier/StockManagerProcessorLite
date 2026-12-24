package ch.sghaier.mystocky.config;

import ch.sghaier.mystocky.services.CrmMigrationService;
import ch.sghaier.mystocky.services.DailyFactService;
import ch.sghaier.mystocky.services.DatabaseInitializationService;
import ch.sghaier.mystocky.services.LocationMergeMigrationService;
import ch.sghaier.mystocky.services.SetupStateService;
import ch.sghaier.mystocky.domain.jparepo.JpaUserRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.entities.users.UserRole;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.concurrent.CompletableFuture;

@Component
public class ApplicationInitializer {

    private static final Logger logger = LoggerFactory.getLogger(ApplicationInitializer.class);

    @Autowired
    private DatabaseInitializationService databaseInitializationService;

    @Autowired
    private SetupStateService setupStateService;

    @Autowired
    private JpaUserRepository userRepository;

    @Autowired
    private JpaCompanySettingsRepository companySetupRepository;

    @Autowired(required = false)
    private DailyFactService dailyFactService;

    @Autowired(required = false)
    private CrmMigrationService crmMigrationService;

    @Autowired(required = false)
    private LocationMergeMigrationService locationMergeMigrationService;

    @Value("${application.bootstrap.mode:SAFE}")
    private String bootstrapMode;

    @EventListener(ApplicationReadyEvent.class)
    public void onApplicationReady() {
        logger.info("========================================");
        logger.info("SMP Lite Application Initialization");
        logger.info("Bootstrap mode: {}", bootstrapMode);
        logger.info("========================================");

        try {
            logger.info("Step 1: Database Initialization");
            databaseInitializationService.initializeDatabase();
            logger.info("Database: {}", databaseInitializationService.getDatabaseName());

            logger.info("Step 2: Setup State Initialization");
            Object step = setupStateService.getCurrentStep();
            logger.info("Setup state initialized: step={}", step != null ? step.toString() : "NONE");

            logger.info("Step 3: Legacy data detection for migration");
            boolean hasCompany = companySetupRepository.count() > 0;
            boolean hasAdmin = userRepository.countByRole(UserRole.ADMIN.name()) > 0;

            if ("SAFE".equalsIgnoreCase(bootstrapMode)) {
                if (hasCompany && hasAdmin) {
                    if (!setupStateService.isSetupCompleted()) {
                        logger.info("Legacy data detected (company={} admin={}) — auto-migrating SetupState to DONE", hasCompany, hasAdmin);
                        setupStateService.markCompleted();
                    } else {
                        logger.info("Setup already completed — seeders blocked by SAFE mode");
                    }
                } else if (hasCompany || hasAdmin) {
                    logger.warn("Partial legacy setup detected (company={} admin={}) - keeping setup wizard active", hasCompany, hasAdmin);
                } else {
                    logger.info("Clean database â€” no legacy data, seeders blocked by SAFE mode, setup wizard PENDING");
                }
            } else if ("CLEAN".equalsIgnoreCase(bootstrapMode)) {
                logger.info("CLEAN mode â€” no seeders, setup wizard is the only path");
            }

            setupStateService.markInitialized();

            // Heavy startup work: only if setup already completed (data exists)
            if (setupStateService.isSetupCompleted()) {
                logger.info("Setup completed -- starting background initialization");
                CompletableFuture.runAsync(() -> runBackgroundTasks());
            } else {
                logger.info("Setup PENDING -- skipping background initialization until setup completes");
            }

            logger.info("========================================");
            logger.info("Application Initialization Complete (sync)");
            logger.info("========================================");
        } catch (Exception e) {
            logger.error("Application initialization failed", e);
            throw e;
        }
    }

    private void runBackgroundTasks() {
        logger.info("Step 4: Daily Fact Shadow Build (background)");
        if (dailyFactService != null) {
            try {
                LocalDate today = LocalDate.now();
                for (int i = 0; i < 30; i++) {
                    LocalDate d = today.minusDays(i);
                    dailyFactService.buildDailyFacts(d);
                }
                logger.info("Daily facts built for last 30 days (shadow mode)");
            } catch (Exception e) {
                logger.warn("Daily fact build skipped (shadow mode): {}", e.getMessage());
            }
        } else {
            logger.info("DailyFactService not available -- skipping fact build");
        }

        logger.info("Step 4.5: CRM Customer ID Migration (background)");
        if (crmMigrationService != null) {
            try {
                crmMigrationService.migrateExistingInvoices();
            } catch (Exception e) {
                logger.warn("CRM migration skipped: {}", e.getMessage());
            }
        } else {
            logger.info("CrmMigrationService not available -- skipping");
        }

        logger.info("Step 4.6: Product base-unit data migration disabled; existing data left unchanged");

        logger.info("Step 4.7: Location Duplicate Merge Migration (background)");
        if (locationMergeMigrationService != null) {
            try {
                locationMergeMigrationService.mergeDuplicateLocations();
            } catch (Exception e) {
                logger.warn("Location merge migration skipped: {}", e.getMessage());
            }
        } else {
            logger.info("LocationMergeMigrationService not available -- skipping");
        }

        logger.info("========================================");
        logger.info("Application Background Initialization Complete");
        logger.info("========================================");
    }
}
