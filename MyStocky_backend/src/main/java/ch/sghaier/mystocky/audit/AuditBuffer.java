package ch.sghaier.mystocky.audit;

import ch.sghaier.mystocky.domain.entity.AuditLogJpa;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Queue;
import java.util.concurrent.ConcurrentLinkedQueue;

@Component
public class AuditBuffer {

    private final Queue<AuditLogJpa> queue = new ConcurrentLinkedQueue<>();

    public void add(AuditLogJpa log) {
        log.setTimestamp(LocalDateTime.now());
        queue.add(log);
    }

    public List<AuditLogJpa> drain(int max) {
        List<AuditLogJpa> logs = new ArrayList<>();
        for (int i = 0; i < max; i++) {
            AuditLogJpa log = queue.poll();
            if (log == null) break;
            logs.add(log);
        }
        return logs;
    }

    public boolean isEmpty() {
        return queue.isEmpty();
    }
}
