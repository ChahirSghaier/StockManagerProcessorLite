package ch.sghaier.mystocky.dto.config;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class EnterpriseSignatureConfigDTO {
    private Boolean enabled;
    private String signerName;
    private String signerRole;
    private String stampImageBase64;
    private String stampImageMimeType;
    private Integer stampRenderWidthPx;
    private Boolean digitalSignatureEnabled;
    private String digitalSignatureProvider;
    private String digitalCertificateAlias;
}
