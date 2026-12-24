package ch.sghaier.mystocky.audit;

import ch.sghaier.mystocky.domain.entity.AuditLogJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaAuditLogRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
@EnableScheduling
public class AuditScheduler {

    private final AuditBuffer buffer;
    private final JpaAuditLogRepository repository;

    @Scheduled(fixedDelay = 5000)
    public void persistAudits() {

        if (buffer.isEmpty()) return;

        List<AuditLogJpa> batch = buffer.drain(100);

        if (!batch.isEmpty()) {
            repository.saveAll(batch);
        }
    }
}
