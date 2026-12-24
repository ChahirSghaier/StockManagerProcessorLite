package ch.sghaier.mystocky.dto.audit;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuditLogResponse {
    private String id;
    private String action;
    private String entityType;
    private String entityId;
    private String userId;
    private String details;
    private LocalDateTime timestamp;
    private String status;
}
