package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.dto.pos.PosCashConfigurationRequest;
import ch.sghaier.mystocky.dto.pos.PosCashConfigurationResponse;
import ch.sghaier.mystocky.domain.entity.PosCashConfigurationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaPosCashConfigurationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class PosCashConfigurationService {
    private final JpaPosCashConfigurationRepository repository;

    @Transactional(readOnly = true)
    public PosCashConfigurationResponse getCurrent() {
        return toResponse(getOrCreateDefault());
    }

    @Transactional
    public PosCashConfigurationResponse update(PosCashConfigurationRequest request, String userId) {
        PosCashConfigurationJpa config = getOrCreateDefault();
        config.setRequireOpenSessionForCashPayment(valueOrDefault(request.getRequireOpenSessionForCashPayment(), true));
        config.setRequireAdminApprovalToOpenSession(valueOrDefault(request.getRequireAdminApprovalToOpenSession(), false));
        config.setDefaultOpeningCash(safe(request.getDefaultOpeningCash()));
        config.setAllowNegativeVariance(valueOrDefault(request.getAllowNegativeVariance(), false));
        config.setMaxAllowedVariance(safe(request.getMaxAllowedVariance()));
        config.setAutoSyncEnabled(valueOrDefault(request.getAutoSyncEnabled(), true));
        config.setSyncIntervalSeconds(clamp(request.getSyncIntervalSeconds(), 15, 3600, 120));
        config.setAutoApproveCashSession(valueOrDefault(request.getAutoApproveCashSession(), false));
        config.setDefaultOpeningAmount(safe(request.getDefaultOpeningAmount()));
        config.setPrinterEnabled(valueOrDefault(request.getPrinterEnabled(), false));
        config.setPrinterHost(trimToNull(request.getPrinterHost()));
        config.setPrinterPort(clamp(request.getPrinterPort(), 1, 65535, 9100));
        config.setPrinterPaperWidthMm(clamp(request.getPrinterPaperWidthMm(), 58, 112, 80));
        config.setCurrency(trimToNull(request.getCurrency()) == null ? "TND" : request.getCurrency().trim().toUpperCase());
        config.setUpdatedAt(LocalDateTime.now());
        config.setUpdatedBy(trimToNull(userId));
        return toResponse(repository.save(config));
    }

    private PosCashConfigurationJpa getOrCreateDefault() {
        return repository.findById(PosCashConfigurationJpa.DEFAULT_ID)
                .orElseGet(() -> {
                    PosCashConfigurationJpa config = new PosCashConfigurationJpa();
                    config.setId(PosCashConfigurationJpa.DEFAULT_ID);
                    config.setRequireOpenSessionForCashPayment(true);
                    config.setRequireAdminApprovalToOpenSession(false);
                    config.setDefaultOpeningCash(BigDecimal.ZERO);
                    config.setAllowNegativeVariance(false);
                    config.setMaxAllowedVariance(BigDecimal.ZERO);
                    config.setAutoSyncEnabled(true);
                    config.setSyncIntervalSeconds(120);
                    config.setAutoApproveCashSession(false);
                    config.setDefaultOpeningAmount(BigDecimal.ZERO);
                    config.setPrinterEnabled(false);
                    config.setPrinterHost("");
                    config.setPrinterPort(9100);
                    config.setPrinterPaperWidthMm(80);
                    config.setCurrency("TND");
                    config.setUpdatedAt(LocalDateTime.now());
                    config.setUpdatedBy("system");
                    return repository.save(config);
                });
    }

    private PosCashConfigurationResponse toResponse(PosCashConfigurationJpa config) {
        return PosCashConfigurationResponse.builder()
                .requireOpenSessionForCashPayment(valueOrDefault(config.getRequireOpenSessionForCashPayment(), true))
                .requireAdminApprovalToOpenSession(valueOrDefault(config.getRequireAdminApprovalToOpenSession(), false))
                .defaultOpeningCash(safe(config.getDefaultOpeningCash()))
                .allowNegativeVariance(valueOrDefault(config.getAllowNegativeVariance(), false))
                .maxAllowedVariance(safe(config.getMaxAllowedVariance()))
                .autoSyncEnabled(valueOrDefault(config.getAutoSyncEnabled(), true))
                .syncIntervalSeconds(clamp(config.getSyncIntervalSeconds(), 15, 3600, 120))
                .autoApproveCashSession(valueOrDefault(config.getAutoApproveCashSession(), false))
                .defaultOpeningAmount(safe(config.getDefaultOpeningAmount()))
                .printerEnabled(valueOrDefault(config.getPrinterEnabled(), false))
                .printerHost(config.getPrinterHost())
                .printerPort(clamp(config.getPrinterPort(), 1, 65535, 9100))
                .printerPaperWidthMm(clamp(config.getPrinterPaperWidthMm(), 58, 112, 80))
                .currency(trimToNull(config.getCurrency()) == null ? "TND" : config.getCurrency())
                .updatedAt(config.getUpdatedAt())
                .updatedBy(config.getUpdatedBy())
                .build();
    }

    private BigDecimal safe(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value.max(BigDecimal.ZERO);
    }

    private Boolean valueOrDefault(Boolean value, boolean fallback) {
        return value == null ? fallback : value;
    }

    private int clamp(Integer value, int min, int max, int fallback) {
        int resolved = value == null ? fallback : value;
        return Math.max(min, Math.min(max, resolved));
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
