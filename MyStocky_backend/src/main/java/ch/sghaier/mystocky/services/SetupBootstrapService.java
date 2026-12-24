package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.arbitration.setup.SetupIntentFactory;
import ch.sghaier.mystocky.dto.produit.StockLocationActiveResponse;
import ch.sghaier.mystocky.dto.setup.CompanySetupResponse;
import ch.sghaier.mystocky.dto.setup.SetupAdminRequest;
import ch.sghaier.mystocky.dto.setup.SetupBusinessRequest;
import ch.sghaier.mystocky.dto.setup.SetupCompanyRequest;
import ch.sghaier.mystocky.dto.setup.SetupLocationRequest;
import ch.sghaier.mystocky.dto.setup.SetupOperationsRequest;
import ch.sghaier.mystocky.dto.setup.SetupPrinterRequest;
import ch.sghaier.mystocky.dto.setup.BootstrapState;
import ch.sghaier.mystocky.dto.setup.SetupStatusResponse;
import ch.sghaier.mystocky.entities.config.SetupStep;
import ch.sghaier.mystocky.entities.config.SystemConfigKey;
import ch.sghaier.mystocky.entities.users.UserRole;
import ch.sghaier.mystocky.domain.entity.SetupEventLogJpa;
import ch.sghaier.mystocky.domain.entity.UserJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaUserRepository;
import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaSetupEventLogRepository;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.services.produit.StockLocationAdminService;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import ch.sghaier.mystocky.fiscal.FiscalLocalization;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry;
import ch.sghaier.mystocky.fiscal.TaxProfile;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
@Slf4j
public class SetupBootstrapService {

    private static final String DEFAULT_STORAGE_AREA_CODE_LABEL = "Reserve";
    private static final String DEFAULT_STORAGE_AREA_LABEL = "Réserve";

    private final FiscalLocalizationRegistry fiscalLocalizationRegistry;
    private final SetupStateService setupStateService;
    private final JpaCompanySettingsRepository companySetupRepository;
    private final JpaUserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;
    private final StockLocationAdminService stockLocationAdminService;
    private final SystemConfigService systemConfigService;
    private final SetupStepValidator stepValidator;
    private final JpaSetupEventLogRepository eventLogRepository;
    private final JpaStockLocationRepository stockLocationRepository;
    private final LocationFactory locationFactory;

    private final SetupIntentFactory setupIntentFactory;
    private final IntentLogService intentLogService;
    private final EntityManager entityManager;

    public boolean isAdminCreated() {
        return userRepository.countByRole("ADMIN") > 0;
    }

    public CompanySetupResponse getCompany() {
        CompanySettingsJpa company = companySetupRepository.findAll().stream().findFirst().orElse(null);
        if (company == null) {
            return new CompanySetupResponse();
        }
        String fiscalCountry = company.getFiscalCountry() != null && !company.getFiscalCountry().isBlank()
                ? company.getFiscalCountry()
                : company.getCountry();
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
                .fiscalCountry(fiscalCountry)
                .language(company.getLanguage())
                .configurationSource("FISCAL_LOCALIZATION")
                .build();
    }

    public SetupStatusResponse executeCompanyStep(SetupCompanyRequest request) {
        assertNotInitialized();
        SetupStep current = setupStateService.getCurrentStep();
        if (current.ordinal() >= SetupStep.COMPANY.ordinal()) {
            return buildStatusResponse();
        }

        stepValidator.validateCompany(request);
        String companyName = request.getCompanyName().trim();

        // 1. Authoritative fiscal localization resolution BEFORE any persistence mutation
        String requestedFiscalCountry = request.resolveFiscalCountry();
        FiscalLocalization fiscalLoc = fiscalLocalizationRegistry.resolve(requestedFiscalCountry);

        String resolvedCurrency = fiscalLoc.defaultCurrencyCode();
        int resolvedDecimals = fiscalLoc.currencyDecimals();
        Double resolvedVatRate = fiscalLoc.getActiveTaxProfile(LocalDate.now())
                .flatMap(TaxProfile::getDefaultSalesTax)
                .map(t -> t.rate().doubleValue())
                .orElse(0.19);
        String physicalCountry = request.getCountry() != null && !request.getCountry().isBlank()
                ? request.getCountry().trim()
                : fiscalLoc.countryCode();

        recordBootstrapIntent(setupIntentFactory.fromCompanySetup(request));

        CompanySettingsJpa existing = companySetupRepository.findAll().stream().findFirst().orElse(null);
        CompanySettingsJpa company;
        LocalDateTime now = LocalDateTime.now();

        if (existing != null) {
            boolean businessChanged = !Objects.equals(existing.getCompanyName(), companyName)
                    || !Objects.equals(existing.getStoreName(), request.getStoreName())
                    || !Objects.equals(existing.getAddress(), request.getAddress())
                    || !Objects.equals(existing.getPhone(), request.getPhone())
                    || !Objects.equals(existing.getCountry(), physicalCountry)
                    || !Objects.equals(existing.getFiscalCountry(), fiscalLoc.countryCode())
                    || !Objects.equals(existing.getCurrency(), resolvedCurrency)
                    || !Objects.equals(existing.getCurrencyDecimals(), resolvedDecimals)
                    || (existing.getVatRate() == null || Math.abs(existing.getVatRate() - resolvedVatRate) > 0.0001)
                    || !Objects.equals(existing.getLanguage(), request.getLanguage());

            company = new CompanySettingsJpa();
            company.setId(existing.getId());
            company.setCompanyName(companyName);
            company.setStoreName(request.getStoreName());
            company.setAddress(request.getAddress());
            company.setPhone(request.getPhone());
            company.setEmail(existing.getEmail());
            company.setCountry(physicalCountry);
            company.setFiscalCountry(fiscalLoc.countryCode());
            company.setCurrency(resolvedCurrency);
            company.setCurrencyDecimals(resolvedDecimals);
            company.setVatRate(resolvedVatRate);
            company.setLanguage(request.getLanguage() != null ? request.getLanguage() : existing.getLanguage());
            company.setCreatedAt(existing.getCreatedAt());
            company.setUpdatedAt(businessChanged ? now : existing.getUpdatedAt());
        } else {
            company = new CompanySettingsJpa();
            company.setId(UUID.randomUUID().toString());
            company.setCompanyName(companyName);
            company.setStoreName(request.getStoreName());
            company.setAddress(request.getAddress());
            company.setPhone(request.getPhone());
            company.setCountry(physicalCountry);
            company.setFiscalCountry(fiscalLoc.countryCode());
            company.setCurrency(resolvedCurrency);
            company.setCurrencyDecimals(resolvedDecimals);
            company.setVatRate(resolvedVatRate);
            company.setLanguage(request.getLanguage());
            company.setCreatedAt(now);
            company.setUpdatedAt(now);
        }

        companySetupRepository.save(company);
        entityManager.flush();

        // Note: Duplicate write to systemConfigService.saveConfig(SystemConfigKey.CURRENCY, ...) removed.

        setupStateService.setCompanyId(company.getId());
        if (current == SetupStep.PENDING) {
            setupStateService.advanceStep();
        }

        auditService.log(companyName + " - Company configured", "SUCCESS",
                "Company: " + companyName + " (fiscal=" + fiscalLoc.countryCode() + ", currency=" + resolvedCurrency + ")",
                company.getId(), "SETUP", null);
        logStepEvent("COMPANY", payloadHash(request), "SUCCESS", null);
        return buildStatusResponse();
    }

    public SetupStatusResponse executeAdminStep(SetupAdminRequest request) {
        assertNotInitialized();
        SetupStep current = setupStateService.getCurrentStep();
        if (current.ordinal() >= SetupStep.ADMIN.ordinal()) {
            return buildStatusResponse();
        }
        if (current != SetupStep.COMPANY) {
            throw new IllegalStateException("Cannot setup admin at current step: " + current);
        }

        stepValidator.validateAdmin(request.getUsername(), request.getPassword());
        recordBootstrapIntent(setupIntentFactory.fromAdminSetup(request));
        String username = request.getUsername().trim().toLowerCase();
        String password = request.getPassword();

        if (userRepository.findByUsername(username).isPresent()) {
            throw new IllegalArgumentException("Username already exists: " + username);
        }

        UserJpa admin = new UserJpa();
        admin.setId(UUID.randomUUID().toString());
        admin.setUsername(username);
        admin.setEmail(request.getEmail() != null ? request.getEmail() : username + "@mystocky.com");
        admin.setNom(request.getFullName() != null ? request.getFullName() : "Administrator");
        admin.setPasswordHash(passwordEncoder.encode(password));
        admin.setRole(UserRole.ADMIN.name());
        admin.setGender(request.getGender());
        admin.setActif(true);
        admin.setAccountStatus("ACTIVE");
        admin.setPreferredLanguage(request.getPreferredLanguage() != null ? request.getPreferredLanguage() : "fr");
        admin.setDateCreation(LocalDateTime.now());
        userRepository.save(admin);
        entityManager.flush();

        setupStateService.setAdminUserId(admin.getId());
        setupStateService.advanceStep();

        auditService.log("Admin user created: " + username, "SUCCESS",
                "Admin user: " + username, admin.getId(), "SETUP", null);
        logStepEvent("ADMIN", payloadHash(request), "SUCCESS", null);
        return buildStatusResponse();
    }

    public SetupStatusResponse executeLocationStep(SetupLocationRequest request) {
        assertNotInitialized();
        SetupStep current = setupStateService.getCurrentStep();
        if (current.ordinal() >= SetupStep.LOCATION.ordinal()) {
            return buildStatusResponse();
        }
        if (current != SetupStep.ADMIN) {
            throw new IllegalStateException("Cannot setup location at current step: " + current);
        }

        stepValidator.validateLocation(request);
        recordBootstrapIntent(setupIntentFactory.fromLocationSetup(request));

        String locationCode = setupStateService.getState().getLocationId();
        if (locationCode == null || locationCode.isBlank()) {
            // Enforce canonical initial state (MAGASIN + DOMICILE)
            // Ignore request.getLocationType() which could be a RAYON
            ensureDefaultLocations();

            setupStateService.setLocationId("MAGASIN");

            auditService.log("Default locations guaranteed during setup", "SUCCESS",
                    "Location: MAGASIN & DOMICILE", "MAGASIN", "SETUP", null);

            applyStoreName(request.getStoreName());
            createAisles(request.getAisles());
            ensureDefaultStorageArea();
        }

        setupStateService.advanceStep();
        logStepEvent("LOCATION", payloadHash(request), "SUCCESS", null);
        return buildStatusResponse();
    }

    private void applyStoreName(String storeName) {
        if (storeName == null || storeName.isBlank()) {
            return;
        }
        stockLocationRepository.findByCode("MAGASIN").ifPresent(magasin -> {
            magasin.setLabel(storeName.trim());
            magasin.setUpdatedAt(LocalDateTime.now());
            stockLocationRepository.save(magasin);
            log.info("Setup: MAGASIN label set to '{}'", storeName.trim());
        });
    }

    private void createAisles(List<String> aisles) {
        if (aisles == null || aisles.isEmpty()) {
            return;
        }
        List<String> labels = aisles.stream()
                .filter(a -> a != null && !a.isBlank())
                .map(String::trim)
                .distinct()
                .toList();
        if (labels.isEmpty()) {
            return;
        }
        StockLocationJpa magasin = stockLocationRepository.findByCode("MAGASIN")
                .orElseThrow(() -> new IllegalStateException("MAGASIN must exist before creating aisles"));
        int created = 0;
        for (String label : labels) {
            String code = locationFactory.childCode("MAGASIN", label);
            if (stockLocationRepository.findByCode(code).isPresent()) {
                log.info("Setup: aisle {} already exists, skipped", code);
                continue;
            }
            StockLocationJpa rayon = locationFactory.createChild(magasin, label, LocationKind.DEPARTMENT);
            stockLocationRepository.save(rayon);
            created++;
            log.info("Setup: created aisle {} ({} children of MAGASIN)", code, label);
        }
        auditService.log("Aisles configured during setup", "SUCCESS",
                created + " aisle(s) created under MAGASIN", "MAGASIN", "SETUP", null);
    }

    private void ensureDefaultStorageArea() {
        StockLocationJpa store = stockLocationRepository.findByCode("MAGASIN")
                .orElseThrow(() -> new IllegalStateException("MAGASIN must exist before creating its default storage area"));
        if (hasActiveStorageAreaBelow(store.getCode())) {
            return;
        }

        String defaultAreaCode = locationFactory.childCode(store.getCode(), DEFAULT_STORAGE_AREA_CODE_LABEL);
        StockLocationJpa existing = stockLocationRepository.findByCode(defaultAreaCode).orElse(null);
        if (existing != null) {
            if (existing.getKind() != LocationKind.STORAGE_AREA
                    || existing.getParent() == null
                    || !store.getCode().equals(existing.getParent().getCode())) {
                throw new IllegalStateException("Default storage-area code is already used by another location: "
                        + defaultAreaCode);
            }
            if (!Boolean.TRUE.equals(existing.getActive())) {
                existing.setActive(true);
                existing.setUpdatedAt(LocalDateTime.now());
                stockLocationRepository.save(existing);
            }
            return;
        }

        StockLocationJpa storageArea = locationFactory.createChild(
                store, DEFAULT_STORAGE_AREA_CODE_LABEL, LocationKind.STORAGE_AREA);
        storageArea.setLabel(DEFAULT_STORAGE_AREA_LABEL);
        stockLocationRepository.save(storageArea);
        log.info("Setup: created default STORAGE_AREA {} under MAGASIN", storageArea.getCode());
    }

    private boolean hasActiveStorageAreaBelow(String parentCode) {
        for (StockLocationJpa child : stockLocationRepository.findByParent_Code(parentCode)) {
            if (Boolean.TRUE.equals(child.getActive()) && child.getKind() == LocationKind.STORAGE_AREA) {
                return true;
            }
            if (hasActiveStorageAreaBelow(child.getCode())) {
                return true;
            }
        }
        return false;
    }

    public SetupStatusResponse executeBusinessStep(SetupBusinessRequest request) {
        assertNotInitialized();
        SetupStep current = setupStateService.getCurrentStep();
        if (current.ordinal() >= SetupStep.BUSINESS.ordinal()) {
            return buildStatusResponse();
        }
        if (current != SetupStep.LOCATION) {
            throw new IllegalStateException("Cannot setup business config at current step: " + current);
        }

        stepValidator.validateBusiness(request);
        recordBootstrapIntent(setupIntentFactory.fromBusinessSetup(request));

        systemConfigService.saveConfig(SystemConfigKey.INVOICE_NUMBERING_SEED,
                request.getInvoiceNumberingSeed() != null ? request.getInvoiceNumberingSeed() : "INV-000001");

        auditService.log("Business config saved", "SUCCESS",
                "Business configuration completed", null, "SETUP", null);

        setupStateService.advanceStep();
        logStepEvent("BUSINESS", payloadHash(request), "SUCCESS", null);
        return buildStatusResponse();
    }

    public SetupStatusResponse executeOperationsStep(SetupOperationsRequest request) {
        assertNotInitialized();
        SetupStep current = setupStateService.getCurrentStep();
        if (current.ordinal() >= SetupStep.OPERATIONS.ordinal()) {
            return buildStatusResponse();
        }
        if (current != SetupStep.BUSINESS) {
            throw new IllegalStateException("Cannot setup operations config at current step: " + current);
        }

        stepValidator.validateOperations(request);
        recordBootstrapIntent(setupIntentFactory.fromOperationsSetup(request));

        systemConfigService.saveConfig(SystemConfigKey.INVOICE_REMINDER_DELAY_DAYS,
                String.valueOf(request.getInvoiceReminderDelayDays() != null ? request.getInvoiceReminderDelayDays() : 7));
        systemConfigService.saveConfig(SystemConfigKey.PAYMENT_GRACE_PERIOD_DAYS,
                String.valueOf(request.getPaymentGracePeriodDays() != null ? request.getPaymentGracePeriodDays() : 15));
        systemConfigService.saveConfig(SystemConfigKey.STOCK_ALERT_THRESHOLD,
                String.valueOf(request.getStockAlertThreshold() != null ? request.getStockAlertThreshold() : 10));
        systemConfigService.saveConfig(SystemConfigKey.OFFLINE_FIRST,
                String.valueOf(request.getOfflineFirst() != null ? request.getOfflineFirst() : Boolean.FALSE));
        systemConfigService.saveConfig(SystemConfigKey.MULTI_LOCATION,
                String.valueOf(request.getMultiLocation() != null ? request.getMultiLocation() : Boolean.FALSE));

        auditService.log("Operations config saved", "SUCCESS",
                "Operations configuration completed", null, "SETUP", null);

        setupStateService.advanceStep();
        logStepEvent("OPERATIONS", payloadHash(request), "SUCCESS", null);
        return buildStatusResponse();
    }

    public SetupStatusResponse executePrinterStep(SetupPrinterRequest request) {
        assertNotInitialized();
        SetupStep current = setupStateService.getCurrentStep();
        if (current.ordinal() >= SetupStep.PRINTER.ordinal()) {
            return buildStatusResponse();
        }
        if (current != SetupStep.OPERATIONS) {
            throw new IllegalStateException("Cannot setup printer config at current step: " + current);
        }

        stepValidator.validatePrinter(request);
        recordBootstrapIntent(setupIntentFactory.fromPrinterSetup(request));

        systemConfigService.saveConfig(SystemConfigKey.DEFAULT_PRINTER,
                request.getDefaultPrinter() != null ? request.getDefaultPrinter() : "");
        systemConfigService.saveConfig(SystemConfigKey.RECEIPT_FORMAT,
                request.getReceiptFormat() != null ? request.getReceiptFormat() : "STANDARD");
        systemConfigService.saveConfig(SystemConfigKey.PAPER_SIZE,
                request.getPaperSize() != null ? request.getPaperSize() : "58mm");

        auditService.log("Printer config saved", "SUCCESS",
                "Printer configuration completed", null, "SETUP", null);

        setupStateService.advanceStep();
        logStepEvent("PRINTER", payloadHash(request), "SUCCESS", null);
        return buildStatusResponse();
    }

    public String getCompanyCurrencyOrDefault(String fallback) {
        return companySetupRepository.findAll().stream()
                .findFirst()
                .map(c -> c.getCurrency() != null ? c.getCurrency() : fallback)
                .orElse(fallback);
    }

    public void ensureDefaultLocations() {
        stockLocationRepository.findByCode("MAGASIN").ifPresentOrElse(existing -> {
            if (!Boolean.TRUE.equals(existing.getActive())
                    || existing.getType() != LocationType.STORE
                    || existing.getKind() != LocationKind.ROOT) {
                existing.setType(LocationType.STORE);
                existing.setKind(LocationKind.ROOT);
                existing.setActive(true);
                existing.setParent(null);
                existing.setLabel("Magasin");
                existing.setUpdatedAt(LocalDateTime.now());
                stockLocationRepository.save(existing);
                log.warn("Setup: normalized legacy MAGASIN location to active STORE (type={}, kind={})",
                        existing.getType(), existing.getKind());
            }
        }, () -> {
            StockLocationJpa defaultLocation = locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN");
            stockLocationRepository.save(defaultLocation);
            log.info("Setup: created default location MAGASIN");
        });

        stockLocationRepository.findByCode("DOMICILE").ifPresentOrElse(existing -> {
            if (!Boolean.TRUE.equals(existing.getActive())
                    || existing.getType() != LocationType.HOME
                    || existing.getKind() != LocationKind.ROOT) {
                existing.setType(LocationType.HOME);
                existing.setKind(LocationKind.ROOT);
                existing.setActive(true);
                existing.setParent(null);
                existing.setLabel("Domicile");
                existing.setUpdatedAt(LocalDateTime.now());
                stockLocationRepository.save(existing);
                log.warn("Setup: normalized legacy DOMICILE location to active HOME (type={}, kind={})",
                        existing.getType(), existing.getKind());
            }
        }, () -> {
            StockLocationJpa defaultLocation = locationFactory.createSystemRoot(LocationType.HOME, "DOMICILE");
            stockLocationRepository.save(defaultLocation);
            log.info("Setup: created default location DOMICILE");
        });
    }

    public SetupStatusResponse finalizeSetup() {
        assertNotInitialized();
        SetupStep current = setupStateService.getCurrentStep();
        if (current.ordinal() >= SetupStep.DONE.ordinal()) {
            return buildStatusResponse();
        }
        if (current != SetupStep.PRINTER && current != SetupStep.LICENSE) {
            throw new IllegalStateException("Cannot finalize setup at current step: " + current);
        }

        recordBootstrapIntent(setupIntentFactory.finalizeSystem());

        setupStateService.advanceStep();
        setupStateService.markCompleted();
        systemConfigService.saveConfig(SystemConfigKey.SYSTEM_INITIALIZED, "true");
        systemConfigService.saveConfig(SystemConfigKey.SYSTEM_IMMUTABLE_BOUND, "true");

        auditService.log("Setup wizard completed", "SUCCESS",
                "System initialized", null, "SETUP", null);
        logStepEvent("FINALIZE", "system_initialized=true", "SUCCESS", null);

        log.info("Setup wizard completed successfully — system initialized");
        return buildStatusResponse();
    }

    private void assertNotInitialized() {
        String val = systemConfigService.getConfig(SystemConfigKey.SYSTEM_INITIALIZED, "false");
        if ("true".equalsIgnoreCase(val) || "1".equals(val)) {
            throw new IllegalStateException("System is already initialized. Setup steps are locked.");
        }
    }

    private void logStepEvent(String step, String payloadHash, String result, String errorMessage) {
        try {
            SetupEventLogJpa event = new SetupEventLogJpa();
            event.setId(UUID.randomUUID().toString());
            event.setStep(step);
            event.setTimestamp(LocalDateTime.now());
            event.setPayloadHash(payloadHash != null ? payloadHash : "");
            event.setResult(result);
            event.setSource("API");
            event.setErrorMessage(errorMessage);
            event.setCreatedAt(LocalDateTime.now());
            eventLogRepository.save(event);
        } catch (Exception e) {
            log.warn("Failed to persist setup event log for step {}: {}", step, e.getMessage());
        }
    }

    private String payloadHash(Object request) {
        try {
            if (request == null) return "";
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(request.toString().getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte b : hash) hex.append(String.format("%02x", b));
            return hex.substring(0, 16);
        } catch (Exception e) {
            return "";
        }
    }

    private void recordBootstrapIntent(ch.sghaier.mystocky.arbitration.IntentDecision decision) {
        try {
            intentLogService.recordIntent(
                    decision.kind(),
                    decision.correlationId(),
                    "SETUP_BOOTSTRAP",
                    "system",
                    decision.resourceKey(),
                    decision.payload(),
                    "emitted",
                    true,
                    0L
            );
            log.debug("Hybrid bootstrap intent recorded: kind={} id={}", decision.kind(), decision.intentId());
        } catch (Exception e) {
            log.warn("Hybrid bootstrap intent emission failed (non-fatal): {}", e.getMessage());
        }
    }

    private SetupStatusResponse buildStatusResponse() {
        SetupStateService ss = setupStateService;
        SetupStatusResponse.SetupStatusResponseBuilder builder = SetupStatusResponse.builder()
                .state(BootstrapState.READY)
                .completed(ss.isSetupCompleted())
                .step(ss.getCurrentStep().name());

        companySetupRepository.findAll().stream().findFirst().ifPresent(c -> {
            String fiscalCountry = c.getFiscalCountry() != null && !c.getFiscalCountry().isBlank()
                    ? c.getFiscalCountry()
                    : c.getCountry();
            builder.country(c.getCountry())
                    .fiscalCountry(fiscalCountry)
                    .currency(c.getCurrency())
                    .currencyDecimals(c.getCurrencyDecimals())
                    .defaultTaxRate(c.getVatRate() != null ? BigDecimal.valueOf(c.getVatRate()) : null)
                    .fiscalLocalization(fiscalCountry)
                    .configurationSource("FISCAL_LOCALIZATION");
        });

        return builder.build();
    }
}
