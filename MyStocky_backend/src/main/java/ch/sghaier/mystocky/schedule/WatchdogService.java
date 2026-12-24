package ch.sghaier.mystocky.schedule;

import ch.sghaier.mystocky.dto.system.SystemHealthResponse;
import ch.sghaier.mystocky.services.SystemHealthService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Slf4j
@Service
@RequiredArgsConstructor
@ConditionalOnProperty(name = "app.watchdog.enabled", havingValue = "true", matchIfMissing = true)
public class WatchdogService {

    private final SystemHealthService systemHealthService;

    @Scheduled(fixedDelayString = "${app.watchdog.interval-ms:60000}")
    public void performHealthCheck() {
        SystemHealthResponse health = systemHealthService.getHealth();
        if ("DOWN".equals(health.getStatus())) {
            log.error("WATCHDOG: System is DOWN (DB={}). Initiating shutdown for external restart.", health.getDbStatus());
            log.warn("WATCHDOG: Uptime={}s, Warnings={}", health.getUptimeSeconds(), health.getWarnings());
            doShutdown();
        } else if ("DEGRADED".equals(health.getStatus())) {
            log.warn("WATCHDOG: System is DEGRADED. Uptime={}s, Warnings={}", health.getUptimeSeconds(), health.getWarnings());
        } else {
            log.debug("WATCHDOG: System UP. Uptime={}s", health.getUptimeSeconds());
        }
    }

    private void doShutdown() {
        log.warn("WATCHDOG: Forcing JVM exit for external watchdog restart (exit code 75)");
        System.exit(75);
    }
}
