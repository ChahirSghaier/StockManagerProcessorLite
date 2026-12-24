package ch.sghaier.mystocky.dto.audit;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record MigrationAuditReport<T>(
    String runId,
    String timestamp,
    AuditSummary summary,
    HealthStatus health,
    List<String> warnings,
    List<T> details
) {
    public static <T> MigrationAuditReport<T> create(
            AuditSummary summary, HealthStatus health, List<String> warnings, List<T> details) {
        String runId = UUID.randomUUID().toString().substring(0, 8);
        String timestamp = LocalDateTime.now().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME);
        return new MigrationAuditReport<>(runId, timestamp, summary, health, warnings, details);
    }

    public String toCsv() {
        StringBuilder sb = new StringBuilder();
        sb.append("productId,locationCode,unitName,unitCode,classification\n");
        for (T detail : details) {
            if (detail instanceof UnitAuditEntry e) {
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
        sb.append("=== Audit Report ===\n");
        sb.append("Run ID    : ").append(runId).append("\n");
        sb.append("Timestamp : ").append(timestamp).append("\n");
        sb.append("Health    : ").append(health.name()).append("\n");
        sb.append("\n--- Summary ---\n");
        sb.append(String.format("  Total balances     : %,d%n", summary.total()));
        sb.append(String.format("  CANONICAL          : %,d%n", summary.canonical()));
        sb.append(String.format("  NORMALIZABLE       : %,d%n", summary.normalizable()));
        sb.append(String.format("  UNKNOWN            : %,d%n", summary.unknown()));
        sb.append(String.format("  Coverage           : %.2f%%%n", summary.coveragePercent()));
        sb.append(String.format("  Aliases normalized : %,d%n", summary.aliasesNormalized()));
        if (!summary.topLegacyValues().isEmpty()) {
            sb.append("\n--- Top legacy values ---\n");
            sb.append(String.format("  %-20s %-20s %s%n", "Value", "→ Normalized To", "Count"));
            for (LegacyEntry e : summary.topLegacyValues()) {
                sb.append(String.format("  %-20s %-20s %,d%n", e.value(), "→ " + e.normalizedTo(), e.count()));
            }
        }
        if (!summary.breakdownByUnitCode().isEmpty()) {
            sb.append("\n--- Breakdown by UnitCode ---\n");
            for (var e : summary.breakdownByUnitCode().entrySet()) {
                sb.append(String.format("  %-20s : %,d%n", e.getKey(), e.getValue()));
            }
        }
        if (!warnings.isEmpty()) {
            sb.append("\n--- Warnings ---\n");
            for (String w : warnings) sb.append("  - ").append(w).append("\n");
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
