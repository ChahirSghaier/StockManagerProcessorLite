package ch.sghaier.mystocky.dto.system;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.Map;

@Data
@NoArgsConstructor
@Builder
@AllArgsConstructor
public class SystemHealthResponse {
    private String status;
    private long uptimeSeconds;
    private String dbStatus;
    private Map<String, Object> memory;
    private Map<String, Object> disk;
    private int activeThreads;
    private List<String> warnings;
    private String jvmVersion;
    private String osInfo;
}
