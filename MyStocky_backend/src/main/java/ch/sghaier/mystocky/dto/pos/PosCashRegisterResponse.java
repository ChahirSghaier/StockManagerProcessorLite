package ch.sghaier.mystocky.dto.pos;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PosCashRegisterResponse {
    private String id;
    private String code;
    private String name;
    private String siteId;
    private String status;
    private String deviceType;
    private String assignedUserId;
    private Boolean requireAdminApprovalOverride;
    @Builder.Default
    private Map<String, Object> configuration = new HashMap<>();
    private String activeSessionId;
    private String activeUserId;
    private String activeSessionStatus;
    private LocalDateTime activeSessionOpenedAt;
    private Boolean available;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private String updatedBy;
}
