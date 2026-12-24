package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.audit.AuditBuffer;
import ch.sghaier.mystocky.domain.entity.AuditLogJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaAuditLogRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuditService {

    private final AuditBuffer buffer;
    private final JpaAuditLogRepository auditLogRepository;

    public void log(
            String action,
            String status,
            String details,
            String entityId,
            String entityType,
            String userId
    ) {
        AuditLogJpa entry = new AuditLogJpa();
        entry.setId(UUID.randomUUID().toString());
        entry.setAction(action);
        entry.setEntityId(entityId);
        entry.setEntityType(entityType);
        entry.setDetails(details);
        entry.setStatus(status);
        entry.setTimestamp(LocalDateTime.now());
        entry.setUserId(userId);

        try {
            auditLogRepository.save(entry);
        } catch (Exception ex) {
            log.warn("Audit persistence fallback to buffer for action {}", action, ex);
            buffer.add(entry);
        }
    }
}
