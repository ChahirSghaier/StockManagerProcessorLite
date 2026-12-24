package ch.sghaier.mystocky.mappers;

import ch.sghaier.mystocky.domain.entity.AuditLogJpa;
import ch.sghaier.mystocky.dto.audit.AuditLogResponse;
import org.springframework.stereotype.Component;

@Component
public class AuditLogMapper {

    public AuditLogResponse toResponse(AuditLogJpa entity) {
        if (entity == null) return null;
        return AuditLogResponse.builder()
                .id(entity.getId())
                .action(entity.getAction())
                .entityType(entity.getEntityType())
                .entityId(entity.getEntityId())
                .userId(entity.getUserId())
                .details(entity.getDetails())
                .timestamp(entity.getTimestamp())
                .status(entity.getStatus())
                .build();
    }
}
