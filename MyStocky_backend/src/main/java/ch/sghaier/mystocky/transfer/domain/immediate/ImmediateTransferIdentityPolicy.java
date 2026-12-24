package ch.sghaier.mystocky.transfer.domain.immediate;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;

public class ImmediateTransferIdentityPolicy {
    public String fingerprint(String source, String destination, List<ImmediateTransferRequestLine> lines) {
        StringBuilder canonical = new StringBuilder();
        appendPart(canonical, source);
        appendPart(canonical, destination);
        if (lines == null) {
            appendPart(canonical, null);
        } else {
            appendPart(canonical, Integer.toString(lines.size()));
            for (ImmediateTransferRequestLine line : lines) {
                if (line == null) {
                    appendPart(canonical, null);
                    continue;
                }
                appendPart(canonical, line.productId());
                appendPart(canonical, line.quantity() == null ? null : canonicalQuantity(line.quantity()));
            }
        }
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(canonical.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is not available", exception);
        }
    }

    private String canonicalQuantity(BigDecimal quantity) {
        return quantity.signum() == 0 ? "0" : quantity.stripTrailingZeros().toPlainString();
    }

    private void appendPart(StringBuilder target, String value) {
        if (value == null) {
            target.append("-1:");
            return;
        }
        target.append(value.length()).append(':').append(value);
    }
}
