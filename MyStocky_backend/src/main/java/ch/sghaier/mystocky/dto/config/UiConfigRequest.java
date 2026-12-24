package ch.sghaier.mystocky.dto.config;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UiConfigRequest {
    private Boolean darkModeEnabled;
    private AgentModulesConfigDTO agentModules;
    private EnterpriseSignatureConfigDTO enterpriseSignature;
}
