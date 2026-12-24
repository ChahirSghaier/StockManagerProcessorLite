package ch.sghaier.mystocky.services.monitoring;

import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import java.time.Duration;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class InvoiceMetricsService {

    private final JpaInvoiceRepository invoiceRepository;

    private final Instant startedAt = Instant.now();
    private long successCount = 0;
    private long failureCount = 0;
    private long duplicateBlockedCount = 0;

    public synchronized void recordSuccess() { successCount++; }
    public synchronized void recordFailure() { failureCount++; }
    public synchronized void recordDuplicateBlocked() { duplicateBlockedCount++; }

    public synchronized InvoiceMetricsSnapshot getSnapshot() {
        long total = successCount + failureCount;
        double successRate = total > 0 ? (double) successCount / total : 1.0;
        return new InvoiceMetricsSnapshot(
                total,
                successRate,
                total > 0 ? 1.0 - successRate : 0.0,
                duplicateBlockedCount,
                Duration.between(startedAt, Instant.now()).toMillis()
        );
    }

    public record InvoiceMetricsSnapshot(
            long totalProcessed,
            double successRate,
            double failureRate,
            long duplicateBlockedCount,
            long uptimeMs
    ) {}
}
