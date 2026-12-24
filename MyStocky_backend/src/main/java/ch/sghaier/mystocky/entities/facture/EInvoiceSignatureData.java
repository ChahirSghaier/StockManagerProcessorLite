package ch.sghaier.mystocky.entities.facture;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class EInvoiceSignatureData {
    private Boolean digitalSignatureRequired;
    private Boolean digitalSignatureEnabled;
    private Boolean digitalSignatureApplied;
    private Boolean digitalSignatureVerified;
    private String digitalSignatureProvider;
    private String digitalCertificateAlias;
    private String signatureAlgorithm;
    private String signatureValue;
    private String payloadHash;
    private String documentHash;
    private String canonicalPayloadVersion;
    private String signatureContext;
    private String signedByUserId;
    private LocalDateTime signedAt;
    private String statusMessage;
}
