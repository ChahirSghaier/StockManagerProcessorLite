package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.system.SystemHealthResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import javax.sql.DataSource;
import java.io.File;
import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.lang.management.MemoryUsage;
import java.lang.management.ThreadMXBean;
import java.sql.Connection;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class SystemHealthService {

    private final DataSource dataSource;

    public SystemHealthResponse getHealth() {
        List<String> warnings = new ArrayList<>();
        String dbStatus = checkDatabase();
        if (!"UP".equals(dbStatus)) {
            warnings.add("Database is unreachable");
        }

        MemoryMXBean memoryBean = ManagementFactory.getMemoryMXBean();
        MemoryUsage heap = memoryBean.getHeapMemoryUsage();
        MemoryUsage nonHeap = memoryBean.getNonHeapMemoryUsage();

        Map<String, Object> memory = new HashMap<>();
        memory.put("heapUsedMb", mb(heap.getUsed()));
        memory.put("heapMaxMb", mb(heap.getMax()));
        memory.put("heapPercent", heap.getMax() > 0 ? (int) (heap.getUsed() * 100 / heap.getMax()) : 0);
        memory.put("nonHeapUsedMb", mb(nonHeap.getUsed()));

        if (heap.getMax() > 0 && heap.getUsed() > heap.getMax() * 0.9) {
            warnings.add("Heap memory usage above 90%");
        }

        File root = new File(".");
        long freeBytes = root.getFreeSpace();
        long totalBytes = root.getTotalSpace();

        Map<String, Object> disk = new HashMap<>();
        disk.put("freeGb", gb(freeBytes));
        disk.put("totalGb", gb(totalBytes));
        disk.put("usedPercent", totalBytes > 0 ? (int) ((totalBytes - freeBytes) * 100 / totalBytes) : 0);

        if (totalBytes > 0 && (double) freeBytes / totalBytes < 0.1) {
            warnings.add("Disk space below 10%");
        }

        ThreadMXBean threadBean = ManagementFactory.getThreadMXBean();
        long uptimeMs = ManagementFactory.getRuntimeMXBean().getUptime();

        String overallStatus;
        if (!"UP".equals(dbStatus)) {
            overallStatus = "DOWN";
        } else if (!warnings.isEmpty()) {
            overallStatus = "DEGRADED";
        } else {
            overallStatus = "UP";
        }

        return SystemHealthResponse.builder()
                .status(overallStatus)
                .uptimeSeconds(uptimeMs / 1000)
                .dbStatus(dbStatus)
                .memory(memory)
                .disk(disk)
                .activeThreads(threadBean.getThreadCount())
                .warnings(warnings)
                .jvmVersion(System.getProperty("java.version", "unknown"))
                .osInfo(System.getProperty("os.name", "unknown"))
                .build();
    }

    private String checkDatabase() {
        try (Connection conn = dataSource.getConnection()) {
            if (conn.isValid(5)) {
                return "UP";
            }
            return "DOWN";
        } catch (Exception e) {
            log.warn("Database health check failed: {}", e.getMessage());
            return "DOWN";
        }
    }

    private long mb(long bytes) {
        return bytes / (1024 * 1024);
    }

    private long gb(long bytes) {
        return bytes / (1024 * 1024 * 1024);
    }
}
