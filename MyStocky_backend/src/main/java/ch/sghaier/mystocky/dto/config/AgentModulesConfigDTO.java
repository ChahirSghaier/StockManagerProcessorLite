package ch.sghaier.mystocky.dto.config;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AgentModulesConfigDTO {
    private Boolean stockEntry;
    private Boolean productInput;
    private Boolean productsList;
    private Boolean invoiceUpload;
    private Boolean createFacture;
    private Boolean paymentApproval;
    private Boolean invoiceView;
}
