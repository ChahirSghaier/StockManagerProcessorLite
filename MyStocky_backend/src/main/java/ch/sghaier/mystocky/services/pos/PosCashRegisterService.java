package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.pos.PosCashConfigurationRequest;
import ch.sghaier.mystocky.dto.pos.PosCashConfigurationResponse;
import ch.sghaier.mystocky.dto.pos.PosCashRegisterRequest;
import ch.sghaier.mystocky.dto.pos.PosCashRegisterResponse;
import ch.sghaier.mystocky.dto.pos.PosCashSessionSyncRequest;
import ch.sghaier.mystocky.domain.entity.PosCashRegisterJpa;
import ch.sghaier.mystocky.domain.entity.RegisterConfiguration;
import ch.sghaier.mystocky.domain.jparepo.JpaPosCashRegisterRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaPosCashRegisterSpecifications;
import ch.sghaier.mystocky.domain.entity.PosCashSessionJpa;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class PosCashRegisterService {
    private final JpaPosCashRegisterRepository repository;

    @Transactional(readOnly = true)
    public PagedResponse<PosCashRegisterResponse> listRegisters(int page, int pageSize, String status, String siteId, String search) {
        int safePage = Math.max(page, 0);
        int safePageSize = Math.max(1, Math.min(pageSize, 100));

        Specification<PosCashRegisterJpa> spec = JpaPosCashRegisterSpecifications.buildSearch(status, siteId, search);
        Page<PosCashRegisterJpa> result = repository.findAll(
                spec,
                PageRequest.of(safePage, safePageSize, Sort.by(Sort.Direction.ASC, "code"))
        );

        List<PosCashRegisterResponse> content = result.getContent().stream()
                .map(this::toResponse)
                .toList();

        return PagedResponse.<PosCashRegisterResponse>builder()
                .content(content)
                .page(safePage)
                .pageSize(safePageSize)
                .totalElements(result.getTotalElements())
                .totalPages(result.getTotalPages())
                .hasNext(result.hasNext())
                .hasPrevious(result.hasPrevious())
                .build();
    }

    @Transactional(readOnly = true)
    public PosCashRegisterResponse getRegister(String identifier) {
        return toResponse(findByIdOrCode(identifier));
    }

    @Transactional(readOnly = true)
    public PosCashConfigurationResponse getRegisterConfiguration(String identifier) {
        return toConfigurationResponse(findByIdOrCode(identifier));
    }

    @Transactional
    public PosCashRegisterResponse createRegister(PosCashRegisterRequest request, String userId) {
        String code = normalizeCode(request.getCode());
        repository.findByCode(code).ifPresent(existing -> {
            throw new IllegalArgumentException("Code caisse deja utilise");
        });

        LocalDateTime now = LocalDateTime.now();
        PosCashRegisterJpa register = new PosCashRegisterJpa();
        register.setId(UUID.randomUUID().toString());
        register.setCode(code);
        register.setName(normalizeRequired(request.getName(), "Nom caisse obligatoire"));
        register.setSiteId(trimToNull(request.getSiteId()));
        register.setStatus(PosCashRegisterJpa.STATUS_ACTIVE);
        register.setDeviceType(trimToNull(request.getDeviceType()));
        register.setAssignedUserId(trimToNull(request.getAssignedUserId()));
        register.setRequireAdminApprovalOverride(request.getRequireAdminApprovalOverride());
        register.setConfiguration(toRegisterConfiguration(request.getConfiguration()));
        register.setCreatedAt(now);
        register.setUpdatedAt(now);
        register.setUpdatedBy(trimToNull(userId));

        return toResponse(repository.save(register));
    }

    @Transactional
    public PosCashRegisterResponse updateRegister(String identifier, PosCashRegisterRequest request, String userId) {
        PosCashRegisterJpa register = findByIdOrCode(identifier);
        String nextCode = normalizeCode(request.getCode());
        if (!nextCode.equals(register.getCode())) {
            repository.findByCode(nextCode).ifPresent(existing -> {
                if (!existing.getId().equals(register.getId())) {
                    throw new IllegalArgumentException("Code caisse deja utilise");
                }
            });
        }

        register.setCode(nextCode);
        register.setName(normalizeRequired(request.getName(), "Nom caisse obligatoire"));
        register.setSiteId(trimToNull(request.getSiteId()));
        register.setDeviceType(trimToNull(request.getDeviceType()));
        register.setAssignedUserId(trimToNull(request.getAssignedUserId()));
        register.setRequireAdminApprovalOverride(request.getRequireAdminApprovalOverride());
        register.setConfiguration(toRegisterConfiguration(request.getConfiguration()));
        register.setUpdatedAt(LocalDateTime.now());
        register.setUpdatedBy(trimToNull(userId));
        return toResponse(repository.save(register));
    }

    @Transactional
    public PosCashRegisterResponse updateStatus(String identifier, String status, String userId) {
        PosCashRegisterJpa register = findByIdOrCode(identifier);
        String nextStatus = normalizeRequired(status, "Statut caisse obligatoire").toUpperCase(Locale.ROOT);
        if (!List.of(PosCashRegisterJpa.STATUS_ACTIVE, PosCashRegisterJpa.STATUS_BLOCKED, PosCashRegisterJpa.STATUS_ARCHIVED).contains(nextStatus)) {
            throw new IllegalArgumentException("Statut caisse invalide");
        }
        register.setStatus(nextStatus);
        register.setUpdatedAt(LocalDateTime.now());
        register.setUpdatedBy(trimToNull(userId));
        if (!PosCashRegisterJpa.STATUS_ACTIVE.equals(nextStatus)) {
            clearActiveSession(register);
        }
        return toResponse(repository.save(register));
    }

    @Transactional
    public PosCashConfigurationResponse updateRegisterConfiguration(String identifier, PosCashConfigurationRequest request, String userId) {
        PosCashRegisterJpa register = findByIdOrCode(identifier);
        RegisterConfiguration configuration = register.getConfiguration();
        if (configuration == null) {
            configuration = new RegisterConfiguration();
            register.setConfiguration(configuration);
        }
        
        configuration.setRequireOpenSessionForCashPayment(valueOrDefault(request.getRequireOpenSessionForCashPayment(), true));
        configuration.setRequireAdminApprovalToOpenSession(valueOrDefault(request.getRequireAdminApprovalToOpenSession(), false));
        configuration.setDefaultOpeningCash(safe(request.getDefaultOpeningCash()));
        configuration.setAllowNegativeVariance(valueOrDefault(request.getAllowNegativeVariance(), false));
        configuration.setMaxAllowedVariance(safe(request.getMaxAllowedVariance()));
        configuration.setAutoSyncEnabled(valueOrDefault(request.getAutoSyncEnabled(), true));
        configuration.setSyncIntervalSeconds(clamp(request.getSyncIntervalSeconds(), 15, 3600, 120));
        configuration.setPrinterEnabled(valueOrDefault(request.getPrinterEnabled(), false));
        configuration.setPrinterHost(trimToNull(request.getPrinterHost()));
        configuration.setPrinterPort(clamp(request.getPrinterPort(), 1, 65535, 9100));
        configuration.setPrinterPaperWidthMm(clamp(request.getPrinterPaperWidthMm(), 58, 112, 80));
        configuration.setCurrency(trimToNull(request.getCurrency()) == null ? "TND" : request.getCurrency().trim().toUpperCase(Locale.ROOT));

        register.setUpdatedAt(LocalDateTime.now());
        register.setUpdatedBy(trimToNull(userId));
        return toConfigurationResponse(repository.save(register));
    }

    @Transactional
    public PosCashRegisterJpa resolveForSessionRequest(PosCashSessionSyncRequest request, String userId) {
        String id = trimToNull(request.getCashRegisterId());
        if (id != null) {
            return findByIdOrCode(id);
        }

        String code = trimToNull(request.getCashRegisterCode());
        if (code == null) {
            code = "POS-" + normalizeCode(userId);
        }
        String normalizedCode = normalizeCode(code);

        return repository.findByCode(normalizedCode)
                .orElseGet(() -> {
                    PosCashRegisterJpa register = new PosCashRegisterJpa();
                    register.setId(UUID.randomUUID().toString());
                    register.setCode(normalizedCode);
                    register.setName(defaultName(request, normalizedCode));
                    register.setSiteId(trimToNull(request.getSiteId()));
                    register.setStatus(PosCashRegisterJpa.STATUS_ACTIVE);
                    register.setDeviceType(trimToNull(request.getDeviceType()));
                    register.setAssignedUserId(trimToNull(userId));
                    register.setConfiguration(new RegisterConfiguration());
                    register.setCreatedAt(LocalDateTime.now());
                    register.setUpdatedAt(LocalDateTime.now());
                    register.setUpdatedBy(trimToNull(userId));
                    return repository.save(register);
                });
    }

    @Transactional
    public void reflectSessionState(PosCashSessionJpa session) {
        if (!hasText(session.getCashRegisterId())) {
            return;
        }

        repository.findById(session.getCashRegisterId()).ifPresent(register -> {
            String status = trimToNull(session.getStatus());
            boolean active = PosCashSessionService.STATUS_OPEN.equalsIgnoreCase(status)
                    || PosCashSessionService.STATUS_PENDING_APPROVAL.equalsIgnoreCase(status);
            if (active) {
                register.setActiveSessionId(session.getSessionId());
                register.setActiveUserId(session.getAgentId());
                register.setActiveSessionStatus(session.getStatus());
                register.setActiveSessionOpenedAt(session.getOpenedAt());
            } else if (session.getSessionId() != null && session.getSessionId().equals(register.getActiveSessionId())) {
                clearActiveSession(register);
            }
            register.setUpdatedAt(LocalDateTime.now());
            repository.save(register);
        });
    }

    public PosCashRegisterJpa findByIdOrCode(String identifier) {
        String normalized = normalizeRequired(identifier, "Identifiant caisse obligatoire");
        return repository.findById(normalized)
                .or(() -> repository.findByCode(normalizeCode(normalized)))
                .orElseThrow(() -> new IllegalArgumentException("Caisse POS introuvable"));
    }

    public PosCashRegisterResponse toResponse(PosCashRegisterJpa register) {
        return PosCashRegisterResponse.builder()
                .id(register.getId())
                .code(register.getCode())
                .name(register.getName())
                .siteId(register.getSiteId())
                .status(resolveStatus(register))
                .deviceType(register.getDeviceType())
                .assignedUserId(register.getAssignedUserId())
                .requireAdminApprovalOverride(register.getRequireAdminApprovalOverride())
                .configuration(toConfigurationMap(register.getConfiguration()))
                .activeSessionId(register.getActiveSessionId())
                .activeUserId(register.getActiveUserId())
                .activeSessionStatus(register.getActiveSessionStatus())
                .activeSessionOpenedAt(register.getActiveSessionOpenedAt())
                .available(PosCashRegisterJpa.STATUS_ACTIVE.equals(resolveStatus(register)) && !hasText(register.getActiveSessionId()))
                .createdAt(register.getCreatedAt())
                .updatedAt(register.getUpdatedAt())
                .updatedBy(register.getUpdatedBy())
                .build();
    }

    private RegisterConfiguration toRegisterConfiguration(java.util.Map<String, Object> map) {
        RegisterConfiguration config = new RegisterConfiguration();
        if (map == null) return config;
        
        config.setRequireOpenSessionForCashPayment(readBoolean(map, "requireOpenSessionForCashPayment", true));
        config.setRequireAdminApprovalToOpenSession(readBoolean(map, "requireAdminApprovalToOpenSession", false));
        config.setDefaultOpeningCash(readBigDecimal(map, "defaultOpeningCash", BigDecimal.ZERO));
        config.setAllowNegativeVariance(readBoolean(map, "allowNegativeVariance", false));
        config.setMaxAllowedVariance(readBigDecimal(map, "maxAllowedVariance", BigDecimal.ZERO));
        config.setAutoSyncEnabled(readBoolean(map, "autoSyncEnabled", true));
        config.setSyncIntervalSeconds(readInteger(map, "syncIntervalSeconds", 120, 15, 3600));
        config.setPrinterEnabled(readBoolean(map, "printerEnabled", false));
        config.setPrinterHost(readString(map, "printerHost", ""));
        config.setPrinterPort(readInteger(map, "printerPort", 9100, 1, 65535));
        config.setPrinterPaperWidthMm(readInteger(map, "printerPaperWidthMm", 80, 58, 112));
        config.setCurrency(readString(map, "currency", "TND").toUpperCase(Locale.ROOT));
        return config;
    }

    private java.util.Map<String, Object> toConfigurationMap(RegisterConfiguration config) {
        java.util.Map<String, Object> map = new java.util.HashMap<>();
        if (config == null) return map;
        
        map.put("requireOpenSessionForCashPayment", valueOrDefault(config.getRequireOpenSessionForCashPayment(), true));
        map.put("requireAdminApprovalToOpenSession", valueOrDefault(config.getRequireAdminApprovalToOpenSession(), false));
        map.put("defaultOpeningCash", safe(config.getDefaultOpeningCash()));
        map.put("allowNegativeVariance", valueOrDefault(config.getAllowNegativeVariance(), false));
        map.put("maxAllowedVariance", safe(config.getMaxAllowedVariance()));
        map.put("autoSyncEnabled", valueOrDefault(config.getAutoSyncEnabled(), true));
        map.put("syncIntervalSeconds", config.getSyncIntervalSeconds() != null ? config.getSyncIntervalSeconds() : 120);
        map.put("printerEnabled", valueOrDefault(config.getPrinterEnabled(), false));
        map.put("printerHost", config.getPrinterHost());
        map.put("printerPort", config.getPrinterPort() != null ? config.getPrinterPort() : 9100);
        map.put("printerPaperWidthMm", config.getPrinterPaperWidthMm() != null ? config.getPrinterPaperWidthMm() : 80);
        map.put("currency", config.getCurrency() != null ? config.getCurrency() : "TND");
        
        return map;
    }

    private PosCashConfigurationResponse toConfigurationResponse(PosCashRegisterJpa register) {
        RegisterConfiguration configuration = register.getConfiguration();
        if (configuration == null) {
            configuration = new RegisterConfiguration();
        }
        return PosCashConfigurationResponse.builder()
                .requireOpenSessionForCashPayment(valueOrDefault(configuration.getRequireOpenSessionForCashPayment(), true))
                .requireAdminApprovalToOpenSession(valueOrDefault(configuration.getRequireAdminApprovalToOpenSession(), false))
                .defaultOpeningCash(safe(configuration.getDefaultOpeningCash()))
                .allowNegativeVariance(valueOrDefault(configuration.getAllowNegativeVariance(), false))
                .maxAllowedVariance(safe(configuration.getMaxAllowedVariance()))
                .autoSyncEnabled(valueOrDefault(configuration.getAutoSyncEnabled(), true))
                .syncIntervalSeconds(configuration.getSyncIntervalSeconds() != null ? configuration.getSyncIntervalSeconds() : 120)
                .printerEnabled(valueOrDefault(configuration.getPrinterEnabled(), false))
                .printerHost(configuration.getPrinterHost())
                .printerPort(configuration.getPrinterPort() != null ? configuration.getPrinterPort() : 9100)
                .printerPaperWidthMm(configuration.getPrinterPaperWidthMm() != null ? configuration.getPrinterPaperWidthMm() : 80)
                .currency((configuration.getCurrency() != null ? configuration.getCurrency() : "TND").toUpperCase(Locale.ROOT))
                .updatedAt(register.getUpdatedAt())
                .updatedBy(register.getUpdatedBy())
                .build();
    }

    private String defaultName(PosCashSessionSyncRequest request, String code) {
        String name = trimToNull(request.getCashRegisterName());
        return name == null ? "Caisse " + code : name;
    }

    private void clearActiveSession(PosCashRegisterJpa register) {
        register.setActiveSessionId(null);
        register.setActiveUserId(null);
        register.setActiveSessionStatus(null);
        register.setActiveSessionOpenedAt(null);
    }

    private Boolean valueOrDefault(Boolean value, boolean fallback) {
        return value == null ? fallback : value;
    }

    private BigDecimal safe(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value.max(BigDecimal.ZERO);
    }

    private int clamp(Integer value, int min, int max, int fallback) {
        int resolved = value == null ? fallback : value;
        return Math.max(min, Math.min(max, resolved));
    }

    private boolean readBoolean(java.util.Map<String, Object> configuration, String key, boolean fallback) {
        Object value = configuration.get(key);
        if (value instanceof Boolean bool) {
            return bool;
        }
        if (value instanceof String text && hasText(text)) {
            return Boolean.parseBoolean(text);
        }
        return fallback;
    }

    private BigDecimal readBigDecimal(java.util.Map<String, Object> configuration, String key, BigDecimal fallback) {
        Object value = configuration.get(key);
        if (value instanceof BigDecimal bigDecimal) {
            return safe(bigDecimal);
        }
        if (value instanceof Number number) {
            return BigDecimal.valueOf(number.doubleValue()).max(BigDecimal.ZERO);
        }
        if (value instanceof String text && hasText(text)) {
            try {
                return new BigDecimal(text.trim()).max(BigDecimal.ZERO);
            } catch (NumberFormatException ignored) {
                return fallback;
            }
        }
        return fallback;
    }

    private Integer readInteger(java.util.Map<String, Object> configuration, String key, int fallback, int min, int max) {
        Object value = configuration.get(key);
        if (value instanceof Number number) {
            return Math.max(min, Math.min(max, number.intValue()));
        }
        if (value instanceof String text && hasText(text)) {
            try {
                return Math.max(min, Math.min(max, Integer.parseInt(text.trim())));
            } catch (NumberFormatException ignored) {
                return fallback;
            }
        }
        return fallback;
    }

    private String readString(java.util.Map<String, Object> configuration, String key, String fallback) {
        Object value = configuration.get(key);
        String normalized = value == null ? null : trimToNull(String.valueOf(value));
        return normalized == null ? fallback : normalized;
    }

    private String resolveStatus(PosCashRegisterJpa register) {
        return hasText(register.getStatus()) ? register.getStatus() : PosCashRegisterJpa.STATUS_ACTIVE;
    }

    private String normalizeCode(String value) {
        return normalizeRequired(value, "Code caisse obligatoire")
                .trim()
                .toUpperCase(Locale.ROOT)
                .replaceAll("[^A-Z0-9_-]", "-");
    }

    private String normalizeRequired(String value, String message) {
        String normalized = trimToNull(value);
        if (normalized == null) {
            throw new IllegalArgumentException(message);
        }
        return normalized;
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private boolean hasText(String value) {
        return value != null && !value.trim().isEmpty();
    }
}
