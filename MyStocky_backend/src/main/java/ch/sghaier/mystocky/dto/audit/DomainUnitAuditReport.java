package ch.sghaier.mystocky.dto.audit;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record DomainUnitAuditReport(
    String runId,
    String timestamp,
    List<UnitSourceAudit> sources,
    AuditSummary overallSummary,
    HealthStatus overallHealth,
    MigrationReadiness readiness,
    long potentialCollisions,
    List<String> warnings
) {
    public static DomainUnitAuditReport create(
            AuditSummary overallSummary,
            HealthStatus overallHealth,
            MigrationReadiness readiness,
            long potentialCollisions,
            List<String> warnings,
            List<UnitSourceAudit> sources) {
        String runId = UUID.randomUUID().toString().substring(0, 8);
        String ts = LocalDateTime.now().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME);
        return new DomainUnitAuditReport(runId, ts, sources, overallSummary, overallHealth, readiness, potentialCollisions, warnings);
    }

    public String toCsv() {
        StringBuilder sb = new StringBuilder();
        sb.append("source,productId,entityId,unitName,unitCode,classification\n");
        for (UnitSourceAudit source : sources) {
            for (UnitAuditEntry e : source.details()) {
                sb.append(escapeCsv(source.sourceName())).append(",");
                sb.append(escapeCsv(e.productId())).append(",");
                sb.append(escapeCsv(e.locationCode())).append(",");
                sb.append(escapeCsv(e.unitName())).append(",");
                sb.append(e.unitCode() != null ? escapeCsv(e.unitCode()) : "").append(",");
                sb.append(e.classification().name()).append("\n");
            }
        }
        return sb.toString();
    }

    public String toFormattedText() {
        StringBuilder sb = new StringBuilder();
        sb.append("=== Domain Unit Audit Report ===\n");
        sb.append("Run ID    : ").append(runId).append("\n");
        sb.append("Timestamp : ").append(timestamp).append("\n");
        sb.append("Readiness : ").append(readiness.name()).append("\n");
        sb.append("Health    : ").append(overallHealth.name()).append("\n");
        sb.append("\n--- Overall Summary ---\n");
        sb.append(String.format("  Total entries       : %,d%n", overallSummary.total()));
        sb.append(String.format("  CANONICAL           : %,d%n", overallSummary.canonical()));
        sb.append(String.format("  NORMALIZABLE        : %,d%n", overallSummary.normalizable()));
        sb.append(String.format("  UNKNOWN             : %,d%n", overallSummary.unknown()));
        sb.append(String.format("  Coverage            : %.2f%%%n", overallSummary.coveragePercent()));
        sb.append(String.format("  Aliases normalized  : %,d%n", overallSummary.aliasesNormalized()));
        sb.append(String.format("  Potential collisions: %,d%n", potentialCollisions()));

        if (!overallSummary.breakdownByUnitCode().isEmpty()) {
            sb.append("\n--- Breakdown by UnitCode ---\n");
            for (var e : overallSummary.breakdownByUnitCode().entrySet()) {
                sb.append(String.format("  %-20s : %,d%n", e.getKey(), e.getValue()));
            }
        }

        for (UnitSourceAudit source : sources) {
            sb.append("\n=== Source: ").append(source.sourceName()).append(" ===\n");
            sb.append(String.format("  Total: %,d | CANONICAL: %,d | NORMALIZABLE: %,d | UNKNOWN: %,d | Coverage: %.2f%% | Health: %s%n",
                    source.summary().total(),
                    source.summary().canonical(),
                    source.summary().normalizable(),
                    source.summary().unknown(),
                    source.summary().coveragePercent(),
                    source.health().name()));
        }

        if (!warnings().isEmpty()) {
            sb.append("\n--- Warnings ---\n");
            for (String w : warnings()) sb.append("  - ").append(w).append("\n");
        }
        return sb.toString();
    }

    private static String escapeCsv(String s) {
        if (s == null) return "";
        if (s.contains(",") || s.contains("\"") || s.contains("\n")) {
            return "\"" + s.replace("\"", "\"\"") + "\"";
        }
        return s;
    }
}
