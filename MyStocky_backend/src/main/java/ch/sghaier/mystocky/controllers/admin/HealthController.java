package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.services.monitoring.DecisionMetricsService;
import ch.sghaier.mystocky.services.monitoring.InvoiceMetricsService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.lang.management.OperatingSystemMXBean;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/health")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class HealthController {

    private final InvoiceMetricsService invoiceMetrics;
    private final DecisionMetricsService decisionMetrics;

    @GetMapping
    @Intent(IntentType.SYSTEM)
    public ResponseEntity<HealthResponse> health() {
        long uptime = ManagementFactory.getRuntimeMXBean().getUptime() / 1000;
        MemoryMXBean mem = ManagementFactory.getMemoryMXBean();
        double memoryUsed = (double) mem.getHeapMemoryUsage().getUsed() / mem.getHeapMemoryUsage().getMax() * 100;
        double memoryUsedPct = Math.round(memoryUsed * 10.0) / 10.0;

        InvoiceMetricsService.InvoiceMetricsSnapshot inv = invoiceMetrics.getSnapshot();
        DecisionMetricsService.DecisionMetricsSnapshot dec = decisionMetrics.getSnapshot();

        String status = (dec.avgLatencyMs() > 50 || inv.failureRate() > 0.01) ? "DEGRADED"
                : (dec.evaluations() > 0 && (double) dec.alerts() / dec.evaluations() > 0.25) ? "WARNING"
                : "OK";

        return ResponseEntity.ok(new HealthResponse(
                status,
                new SystemMetrics(uptime, memoryUsedPct),
                new InvoiceHealth(inv.totalProcessed(), inv.successRate(), inv.failureRate(), inv.duplicateBlockedCount()),
                new DecisionHealth(dec.evaluations(), dec.alerts(), dec.recommendations(), dec.insights(), dec.avgLatencyMs())
        ));
    }

    private record HealthResponse(
            String status,
            SystemMetrics system,
            InvoiceHealth invoice,
            DecisionHealth decision
    ) {}

    private record SystemMetrics(long uptime, double memory) {}
    private record InvoiceHealth(long totalProcessed, double successRate, double failureRate, long duplicateBlockedCount) {}
    private record DecisionHealth(long evaluations, long alerts, long recommendations, long insights, double avgLatencyMs) {}
}
