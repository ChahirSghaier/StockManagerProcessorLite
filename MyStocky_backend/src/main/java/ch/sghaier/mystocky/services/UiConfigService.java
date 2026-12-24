package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.UiConfigJpa.AgentModulesConfigJpa;
import ch.sghaier.mystocky.domain.entity.UiConfigJpa.EnterpriseSignatureConfigJpa;
import ch.sghaier.mystocky.domain.entity.UiConfigJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaUiConfigRepository;
import ch.sghaier.mystocky.dto.config.AgentModulesConfigDTO;
import ch.sghaier.mystocky.dto.config.EnterpriseSignatureConfigDTO;
import ch.sghaier.mystocky.dto.config.UiConfigRequest;
import ch.sghaier.mystocky.dto.config.UiConfigResponse;
import ch.sghaier.mystocky.services.stock.LocationCodePolicy;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Transactional
public class UiConfigService {

    private static final boolean DEFAULT_DARK_MODE = false;
    private static final List<String> DEFAULT_STOCK_LOCATION_CODES = List.of(LocationCodePolicy.MAGASIN);

    private final JpaUiConfigRepository uiConfigRepository;

    @Transactional(readOnly = true)
    public UiConfigResponse getPublicConfig() {
        return toPublicResponse(getOrCreateDefault());
    }

    @Transactional(readOnly = true)
    public UiConfigResponse getAdminConfig() {
        return toResponse(getOrCreateDefault());
    }

    @Transactional(readOnly = true)
    public List<String> getConfiguredStockLocationCodes() {
        return new ArrayList<>(normalizeStockLocationCodes(getOrCreateDefault().getStockLocationCodes()));
    }

    public String createStockLocation(String rawType, String userId) {
        UiConfigJpa existing = getOrCreateDefault();
        LinkedHashSet<String> configuredCodes = new LinkedHashSet<>(normalizeStockLocationCodes(existing.getStockLocationCodes()));

        String nextCode = resolveStockLocationCode(rawType, configuredCodes);
        if (configuredCodes.add(nextCode)) {
            existing.setStockLocationCodes(new ArrayList<>(configuredCodes));
            existing.setUpdatedAt(LocalDateTime.now());
            existing.setUpdatedBy(userId);
            uiConfigRepository.save(existing);
        }

        return nextCode;
    }

    public void archiveStockLocation(String rawCode, String userId) {
        String locationCode = rawCode != null ? rawCode.trim().toUpperCase() : null;
        if (locationCode == null || locationCode.isBlank()) {
            throw new IllegalArgumentException("Code emplacement invalide");
        }

        if (LocationCodePolicy.MAGASIN.equals(locationCode)) {
            throw new IllegalStateException(LocationCodePolicy.MAGASIN + " est reserve comme emplacement de base et ne peut pas etre archive");
        }

        UiConfigJpa existing = getOrCreateDefault();
        LinkedHashSet<String> configuredCodes = new LinkedHashSet<>(normalizeStockLocationCodes(existing.getStockLocationCodes()));
        if (!configuredCodes.remove(locationCode)) {
            throw new IllegalArgumentException("Emplacement non configure");
        }

        existing.setStockLocationCodes(new ArrayList<>(configuredCodes));
        existing.setUpdatedAt(LocalDateTime.now());
        existing.setUpdatedBy(userId);
        uiConfigRepository.save(existing);
    }

    public UiConfigResponse update(UiConfigRequest request, String userId) {
        UiConfigJpa existing = getOrCreateDefault();

        if (request.getDarkModeEnabled() != null) {
            existing.setDarkModeEnabled(request.getDarkModeEnabled());
        }

        existing.setAgentModules(mergeModules(existing.getAgentModules(), request.getAgentModules()));
        existing.setEnterpriseSignature(mergeEnterpriseSignature(existing.getEnterpriseSignature(), request.getEnterpriseSignature()));
        existing.setUpdatedAt(LocalDateTime.now());
        existing.setUpdatedBy(userId);

        UiConfigJpa saved = uiConfigRepository.save(existing);
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public UiConfigJpa getOrCreateDefault() {
        return uiConfigRepository.findById(UiConfigJpa.DEFAULT_ID)
                .orElseGet(() -> uiConfigRepository.save(defaultConfig()));
    }

    private UiConfigJpa defaultConfig() {
        UiConfigJpa config = new UiConfigJpa();
        config.setId(UiConfigJpa.DEFAULT_ID);
        config.setDarkModeEnabled(DEFAULT_DARK_MODE);
        config.setAgentModules(AgentModulesConfigJpa.defaults());
        config.setEnterpriseSignature(EnterpriseSignatureConfigJpa.defaults());
        config.setStockLocationCodes(defaultStockLocationCodes());
        config.setUpdatedAt(LocalDateTime.now());
        config.setUpdatedBy("system");
        return config;
    }

    private AgentModulesConfigJpa mergeModules(AgentModulesConfigJpa current, AgentModulesConfigDTO request) {
        AgentModulesConfigJpa base = current == null ? AgentModulesConfigJpa.defaults() : current;
        if (request == null) {
            return base;
        }

        AgentModulesConfigJpa result = new AgentModulesConfigJpa();
        result.setStockEntry(resolveFlag(request.getStockEntry(), base.getStockEntry()));
        result.setProductInput(resolveFlag(request.getProductInput(), base.getProductInput()));
        result.setProductsList(resolveFlag(request.getProductsList(), base.getProductsList()));
        result.setInvoiceUpload(resolveFlag(request.getInvoiceUpload(), base.getInvoiceUpload()));
        result.setCreateFacture(resolveFlag(request.getCreateFacture(), base.getCreateFacture()));
        result.setPaymentApproval(resolveFlag(request.getPaymentApproval(), base.getPaymentApproval()));
        result.setInvoiceView(resolveFlag(request.getInvoiceView(), base.getInvoiceView()));
        return result;
    }

    private EnterpriseSignatureConfigJpa mergeEnterpriseSignature(
            EnterpriseSignatureConfigJpa current,
            EnterpriseSignatureConfigDTO request
    ) {
        EnterpriseSignatureConfigJpa base = current == null ? EnterpriseSignatureConfigJpa.defaults() : current;
        if (request == null) {
            return base;
        }

        int renderWidth = normalizeStampWidth(resolveInt(request.getStampRenderWidthPx(), base.getStampRenderWidthPx()));

        EnterpriseSignatureConfigJpa result = new EnterpriseSignatureConfigJpa();
        result.setEnabled(resolveFlag(request.getEnabled(), base.getEnabled()));
        result.setSignerName(resolveString(request.getSignerName(), base.getSignerName()));
        result.setSignerRole(resolveString(request.getSignerRole(), base.getSignerRole()));
        result.setStampImageBase64(resolveString(request.getStampImageBase64(), base.getStampImageBase64()));
        result.setStampImageMimeType(resolveString(request.getStampImageMimeType(), base.getStampImageMimeType()));
        result.setStampRenderWidthPx(renderWidth);
        result.setDigitalSignatureEnabled(resolveFlag(request.getDigitalSignatureEnabled(), base.getDigitalSignatureEnabled()));
        result.setDigitalSignatureProvider(resolveString(request.getDigitalSignatureProvider(), base.getDigitalSignatureProvider()));
        result.setDigitalCertificateAlias(resolveString(request.getDigitalCertificateAlias(), base.getDigitalCertificateAlias()));
        return result;
    }

    private boolean resolveFlag(Boolean requestValue, Boolean currentValue) {
        if (requestValue != null) {
            return requestValue;
        }
        return currentValue == null || currentValue;
    }

    private Integer resolveInt(Integer requestValue, Integer currentValue) {
        if (requestValue != null) {
            return requestValue;
        }
        return currentValue == null ? 110 : currentValue;
    }

    private int normalizeStampWidth(Integer rawWidth) {
        int safe = rawWidth == null ? 110 : rawWidth;
        return Math.max(60, Math.min(220, safe));
    }

    private String resolveString(String requestValue, String currentValue) {
        if (requestValue == null) {
            return currentValue;
        }

        String trimmed = requestValue.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private List<String> defaultStockLocationCodes() {
        return new ArrayList<>(DEFAULT_STOCK_LOCATION_CODES);
    }

    private List<String> normalizeStockLocationCodes(List<String> rawCodes) {
        LinkedHashSet<String> normalized = new LinkedHashSet<>(DEFAULT_STOCK_LOCATION_CODES);

        if (rawCodes != null) {
            for (String rawCode : rawCodes) {
                if (rawCode != null && !rawCode.isBlank()) {
                    normalized.add(rawCode.trim().toUpperCase());
                }
            }
        }

        return new ArrayList<>(normalized);
    }

    private String resolveStockLocationCode(String rawType, Set<String> existingCodes) {
        String normalizedType = String.valueOf(rawType == null ? "" : rawType)
                .trim()
                .toUpperCase(Locale.ROOT);

        return switch (normalizedType) {
            case "STORE", "MAGASIN" -> LocationCodePolicy.MAGASIN;
            default -> throw new IllegalArgumentException("Type d'emplacement invalide pour SMP Lite: " + rawType
                    + ". Les types autorises sont: STORE");
        };
    }

    private UiConfigResponse toPublicResponse(UiConfigJpa config) {
        UiConfigResponse full = toResponse(config);
        EnterpriseSignatureConfigDTO signature = full.getEnterpriseSignature();

        if (signature == null) {
            return full;
        }

        full.setEnterpriseSignature(EnterpriseSignatureConfigDTO.builder()
                .enabled(Boolean.TRUE.equals(signature.getEnabled()))
                .signerName(signature.getSignerName())
                .signerRole(signature.getSignerRole())
                .stampImageBase64(signature.getStampImageBase64())
                .stampImageMimeType(signature.getStampImageMimeType())
                .stampRenderWidthPx(signature.getStampRenderWidthPx())
                .digitalSignatureEnabled(Boolean.TRUE.equals(signature.getDigitalSignatureEnabled()))
                .digitalSignatureProvider(signature.getDigitalSignatureProvider())
                .digitalCertificateAlias(null)
                .build());
        return full;
    }

    private UiConfigResponse toResponse(UiConfigJpa config) {
        AgentModulesConfigJpa modules = config.getAgentModules() == null
                ? AgentModulesConfigJpa.defaults()
                : config.getAgentModules();

        EnterpriseSignatureConfigJpa signature = config.getEnterpriseSignature() == null
                ? EnterpriseSignatureConfigJpa.defaults()
                : config.getEnterpriseSignature();

        return UiConfigResponse.builder()
                .darkModeEnabled(Boolean.TRUE.equals(config.getDarkModeEnabled()))
                .agentModules(AgentModulesConfigDTO.builder()
                        .stockEntry(modules.getStockEntry())
                        .productInput(modules.getProductInput())
                        .productsList(modules.getProductsList())
                        .invoiceUpload(modules.getInvoiceUpload())
                        .createFacture(modules.getCreateFacture())
                        .paymentApproval(modules.getPaymentApproval())
                        .invoiceView(modules.getInvoiceView())
                        .build())
                .enterpriseSignature(EnterpriseSignatureConfigDTO.builder()
                        .enabled(signature.getEnabled())
                        .signerName(signature.getSignerName())
                        .signerRole(signature.getSignerRole())
                        .stampImageBase64(signature.getStampImageBase64())
                        .stampImageMimeType(signature.getStampImageMimeType())
                        .stampRenderWidthPx(normalizeStampWidth(signature.getStampRenderWidthPx()))
                        .digitalSignatureEnabled(signature.getDigitalSignatureEnabled())
                        .digitalSignatureProvider(signature.getDigitalSignatureProvider())
                        .digitalCertificateAlias(signature.getDigitalCertificateAlias())
                        .build())
                .updatedAt(config.getUpdatedAt())
                .updatedBy(config.getUpdatedBy())
                .build();
    }
}
