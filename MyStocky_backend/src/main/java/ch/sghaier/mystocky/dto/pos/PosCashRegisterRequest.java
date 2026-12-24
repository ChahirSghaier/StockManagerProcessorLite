package ch.sghaier.mystocky.dto.pos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.HashMap;
import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PosCashRegisterRequest {
    @NotBlank(message = "Code caisse obligatoire")
    @Size(max = 80, message = "Code caisse trop long")
    private String code;

    @NotBlank(message = "Nom caisse obligatoire")
    @Size(max = 160, message = "Nom caisse trop long")
    private String name;

    @Size(max = 120, message = "Site trop long")
    private String siteId;

    @Size(max = 80, message = "Type appareil trop long")
    private String deviceType;

    @Size(max = 120, message = "Utilisateur assigne trop long")
    private String assignedUserId;

    private Boolean requireAdminApprovalOverride;

    @Builder.Default
    private Map<String, Object> configuration = new HashMap<>();
}
