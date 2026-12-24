package ch.sghaier.mystocky.export.generator.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;

@Service
public class InvoiceQrGeneratorService {

    public String buildValidationPayload(Facture facture, String type, LocalDateTime timestamp) {
        String safeTimestamp = timestamp == null ? LocalDateTime.now().toString() : timestamp.toString();
        String normalizedType = safe(type);
        String hash = sha256Hex(String.join("|",
                safe(facture != null ? facture.getId() : null),
                normalizedType,
                safe(facture != null ? facture.getNumeroFacture() : null),
                safeTimestamp,
                money(facture != null ? facture.getMontantTTC() : null)
        ));

        return "{"
                + "\"invoiceId\":\"" + jsonEscape(facture != null ? facture.getId() : null) + "\","
                + "\"type\":\"" + jsonEscape(normalizedType) + "\","
                + "\"timestamp\":\"" + jsonEscape(safeTimestamp) + "\","
                + "\"hash\":\"" + hash + "\""
                + "}";
    }

    private String sha256Hex(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashed = digest.digest(safe(value).getBytes(StandardCharsets.UTF_8));
            StringBuilder builder = new StringBuilder(hashed.length * 2);
            for (byte b : hashed) {
                builder.append(String.format("%02x", b));
            }
            return builder.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("Hash SHA-256 indisponible", ex);
        }
    }

    private String jsonEscape(String value) {
        return safe(value)
                .replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\n", "\\n")
                .replace("\r", "\\r");
    }

    private String money(BigDecimal value) {
        if (value == null) {
            return "0.000";
        }
        return value.setScale(3, RoundingMode.HALF_UP).toPlainString();
    }

    private String safe(String value) {
        return value == null ? "" : value;
    }
}
