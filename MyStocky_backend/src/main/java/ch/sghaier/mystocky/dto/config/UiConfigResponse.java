package ch.sghaier.mystocky.dto.config;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UiConfigResponse {
    private Boolean darkModeEnabled;
    private AgentModulesConfigDTO agentModules;
    private EnterpriseSignatureConfigDTO enterpriseSignature;
    private LocalDateTime updatedAt;
    private String updatedBy;
}
