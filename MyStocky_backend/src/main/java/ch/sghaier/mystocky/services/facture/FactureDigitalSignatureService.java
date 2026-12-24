package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.entity.UiConfigJpa.EnterpriseSignatureConfigJpa;
import ch.sghaier.mystocky.domain.entity.UiConfigJpa;
import ch.sghaier.mystocky.entities.facture.EInvoiceSignatureData;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.services.UiConfigService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class FactureDigitalSignatureService {

    private static final String SIGNATURE_ALGORITHM = "HmacSHA256";
    private static final String PAYLOAD_VERSION = "v1";

    private final UiConfigService uiConfigService;

    @Value("${einvoice.signature.hmac-secret:${jwt.secret}}")
    private String signatureSecret = "smp-lite-einvoice-hmac-default";

    public void refreshSignature(Facture facture, String userId, String context) {
        if (facture == null) {
            return;
        }

        EnterpriseSignatureConfigJpa signatureConfig = resolveEnterpriseSignatureConfig();
        boolean digitalSignatureEnabled = signatureConfig != null
                && Boolean.TRUE.equals(signatureConfig.getDigitalSignatureEnabled());
        String provider = defaultString(signatureConfig != null ? signatureConfig.getDigitalSignatureProvider() : null, "TUNTRUST");
        String certificateAlias = normalizeOptional(signatureConfig != null ? signatureConfig.getDigitalCertificateAlias() : null);

        String payload = buildCanonicalPayload(facture);
        String payloadHash = sha256Base64Url(payload);
        String documentHash = hashDocument(facture.getDocumentScanne());

        EInvoiceSignatureData data = facture.getEInvoiceSignatureData() != null
                ? facture.getEInvoiceSignatureData()
                : new EInvoiceSignatureData();

        data.setDigitalSignatureRequired(Boolean.TRUE.equals(digitalSignatureEnabled));
        data.setDigitalSignatureEnabled(digitalSignatureEnabled);
        data.setDigitalSignatureProvider(provider);
        data.setDigitalCertificateAlias(certificateAlias);
        data.setSignatureAlgorithm(SIGNATURE_ALGORITHM);
        data.setPayloadHash(payloadHash);
        data.setDocumentHash(documentHash);
        data.setCanonicalPayloadVersion(PAYLOAD_VERSION);
        data.setSignatureContext(defaultString(context, "FACTURE_MUTATION"));
        data.setSignedByUserId(normalizeOptional(userId));
        data.setSignedAt(LocalDateTime.now());

        if (!digitalSignatureEnabled) {
            data.setDigitalSignatureApplied(false);
            data.setDigitalSignatureVerified(false);
            data.setSignatureValue(null);
            data.setStatusMessage("Signature numerique desactivee par configuration admin.");
            facture.setEInvoiceSignatureData(data);
            return;
        }

        try {
            String signatureInput = payloadHash + "|" + defaultString(documentHash, "NO_DOCUMENT_HASH");
            String signatureValue = hmacBase64Url(signatureInput, signatureSecret);

            data.setSignatureValue(signatureValue);
            data.setDigitalSignatureApplied(true);
            data.setDigitalSignatureVerified(true);
            data.setStatusMessage("Signature numerique appliquee (mode preparation e-facture).");
        } catch (Exception ex) {
            log.warn("Signature numerique non bloquante indisponible pour facture {}: {}", facture.getId(), ex.getMessage());
            data.setSignatureValue(null);
            data.setDigitalSignatureApplied(false);
            data.setDigitalSignatureVerified(false);
            data.setStatusMessage("Signature numerique indisponible: verification manuelle requise.");
        }

        facture.setEInvoiceSignatureData(data);
    }

    private EnterpriseSignatureConfigJpa resolveEnterpriseSignatureConfig() {
        UiConfigJpa config = uiConfigService.getOrCreateDefault();
        if (config == null || config.getEnterpriseSignature() == null) {
            return EnterpriseSignatureConfigJpa.defaults();
        }
        return config.getEnterpriseSignature();
    }

    private String buildCanonicalPayload(Facture facture) {
        List<String> lineTokens = new ArrayList<>();
        if (facture.getLignes() != null) {
            for (int i = 0; i < facture.getLignes().size(); i++) {
                LigneFacture line = facture.getLignes().get(i);
                if (line == null) {
                    continue;
                }
                lineTokens.add(String.join("~",
                        String.valueOf(i + 1),
                        safeValue(line.getProduitId()),
                        safeValue(line.getNomProduit()),
                        normalizeDecimal(line.getQuantite() == null ? null : BigDecimal.valueOf(line.getQuantite())),
                        safeValue(line.getUnite()),
                        normalizeDecimal(line.getPrixUnitaire()),
                        normalizeDecimal(line.getSousTotal()),
                        safeValue(line.getSourcePurchaseInvoiceId())
                ));
            }
        }

        return String.join("|",
                PAYLOAD_VERSION,
                safeValue(facture.getId()),
                safeValue(facture.getNumeroFacture()),
                facture.getType() != null ? facture.getType().name() : "",
                facture.getNature() != null ? facture.getNature().name() : "",
                safeValue(facture.getFournisseur()),
                facture.getDateEmission() != null ? facture.getDateEmission().toString() : "",
                facture.getStatut() != null ? facture.getStatut().name() : "",
                normalizeDecimal(facture.getMontantHT()),
                normalizeDecimal(facture.getTva()),
                normalizeDecimal(facture.getMontantTTC()),
                String.join("||", lineTokens)
        );
    }

    private String hashDocument(byte[] content) {
        if (content == null || content.length == 0) {
            return null;
        }
        return sha256Base64Url(content);
    }

    private String sha256Base64Url(String input) {
        byte[] bytes = input == null ? new byte[0] : input.getBytes(StandardCharsets.UTF_8);
        return sha256Base64Url(bytes);
    }

    private String sha256Base64Url(byte[] input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashed = digest.digest(input == null ? new byte[0] : input);
            return Base64.getUrlEncoder().withoutPadding().encodeToString(hashed);
        } catch (Exception ex) {
            throw new IllegalStateException("Hash SHA-256 indisponible", ex);
        }
    }

    private String hmacBase64Url(String payload, String secret) throws Exception {
        Mac mac = Mac.getInstance(SIGNATURE_ALGORITHM);
        SecretKeySpec secretKeySpec = new SecretKeySpec(
                secret.getBytes(StandardCharsets.UTF_8),
                SIGNATURE_ALGORITHM
        );
        mac.init(secretKeySpec);

        byte[] rawHmac = mac.doFinal(defaultString(payload, "").getBytes(StandardCharsets.UTF_8));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(rawHmac);
    }

    private String normalizeDecimal(BigDecimal value) {
        if (value == null) {
            return "0";
        }
        return value.stripTrailingZeros().toPlainString();
    }

    private String safeValue(String value) {
        String normalized = normalizeOptional(value);
        return normalized == null ? "" : normalized;
    }

    private String normalizeOptional(String value) {
        if (value == null) {
            return null;
        }
        String normalized = value.trim();
        return normalized.isEmpty() ? null : normalized;
    }

    private String defaultString(String value, String fallback) {
        if (value == null || value.isBlank()) {
            return fallback;
        }
        return value.trim();
    }
}
