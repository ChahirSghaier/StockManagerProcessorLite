package ch.sghaier.mystocky.services.stock.migration;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

public record MigrationReport(
    String runId,
    String timestamp,
    MigrationSummary summary,
    List<LocationMigrationResult> results,
    List<String> warnings
) {

    public static MigrationReport create(List<LocationMigrationResult> results, List<String> warnings) {
        String runId = UUID.randomUUID().toString().substring(0, 8);
        String timestamp = LocalDateTime.now().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME);
        MigrationSummary summary = computeSummary(results);
        return new MigrationReport(runId, timestamp, summary, results, warnings);
    }

    public String toJson() {
        StringBuilder sb = new StringBuilder();
        sb.append("{\n");
        sb.append("  \"runId\": \"").append(escapeJson(runId)).append("\",\n");
        sb.append("  \"timestamp\": \"").append(escapeJson(timestamp)).append("\",\n");
        sb.append("  \"summary\": {\n");
        sb.append("    \"total\": ").append(summary.total()).append(",\n");
        sb.append("    \"certain\": ").append(summary.certain()).append(",\n");
        sb.append("    \"heuristic\": ").append(summary.heuristic()).append(",\n");
        sb.append("    \"failed\": ").append(summary.failed()).append(",\n");
        sb.append("    \"failRate\": ").append(String.format("%.4f", summary.failRate())).append("\n");
        sb.append("  },\n");
        sb.append("  \"warnings\": [\n");
        for (int i = 0; i < warnings.size(); i++) {
            if (i > 0) sb.append(",\n");
            sb.append("    \"").append(escapeJson(warnings.get(i))).append("\"");
        }
        sb.append("\n  ],\n");
        sb.append("  \"results\": [\n");
        for (int i = 0; i < results.size(); i++) {
            if (i > 0) sb.append(",\n");
            sb.append("    {\n");
            LocationMigrationResult r = results.get(i);
            sb.append("      \"locationCode\": \"").append(escapeJson(r.locationCode())).append("\",\n");
            sb.append("      \"detectedType\": \"").append(escapeJson(r.detectedType())).append("\",\n");
            sb.append("      \"decision\": \"").append(r.decision().name()).append("\",\n");
            sb.append("      \"assignedParent\": ").append(r.assignedParent() != null ? "\"" + escapeJson(r.assignedParent()) + "\"" : "null").append(",\n");
            sb.append("      \"candidates\": [\n");
            List<ParentCandidate> candidates = r.candidates();
            for (int j = 0; j < candidates.size(); j++) {
                if (j > 0) sb.append(",\n");
                ParentCandidate c = candidates.get(j);
                sb.append("        { \"parent\": \"").append(escapeJson(c.parentCode())).append("\", \"score\": ").append(String.format("%.2f", c.score())).append(", \"reason\": \"").append(escapeJson(c.reason())).append("\" }");
            }
            sb.append("\n      ]\n");
            sb.append("    }");
        }
        sb.append("\n  ]\n");
        sb.append("}\n");
        return sb.toString();
    }

    public String toCsv() {
        StringBuilder sb = new StringBuilder();
        sb.append("code,type,status,parent,score,reason\n");
        for (LocationMigrationResult r : results) {
            String parent = r.assignedParent() != null ? r.assignedParent() : "";
            String score = "";
            String reason = "";
            if (!r.candidates().isEmpty()) {
                ParentCandidate best = r.candidates().get(0);
                score = String.format("%.4f", best.score());
                reason = escapeCsv(best.reason());
            }
            sb.append(escapeCsv(r.locationCode())).append(",");
            sb.append(escapeCsv(r.detectedType())).append(",");
            sb.append(r.decision().name()).append(",");
            sb.append(escapeCsv(parent)).append(",");
            sb.append(score).append(",");
            sb.append(reason).append("\n");
        }
        return sb.toString();
    }

    private static MigrationSummary computeSummary(List<LocationMigrationResult> results) {
        int certain = 0, heuristic = 0, failed = 0;
        java.util.Map<String, Integer> certainByType = new java.util.LinkedHashMap<>();
        java.util.Map<String, Integer> heuristicByType = new java.util.LinkedHashMap<>();
        java.util.Map<String, Integer> failedByType = new java.util.LinkedHashMap<>();
        for (LocationMigrationResult r : results) {
            String type = r.detectedType();
            switch (r.decision()) {
                case CERTAIN -> { certain++; certainByType.merge(type, 1, Integer::sum); }
                case HEURISTIC -> { heuristic++; heuristicByType.merge(type, 1, Integer::sum); }
                case FAILED -> { failed++; failedByType.merge(type, 1, Integer::sum); }
            }
        }
        return new MigrationSummary(results.size(), certain, heuristic, failed, certainByType, heuristicByType, failedByType);
    }

    private static String escapeJson(String s) {
        if (s == null) return "";
        return s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n").replace("\r", "\\r").replace("\t", "\\t");
    }

    private static String escapeCsv(String s) {
        if (s == null) return "";
        if (s.contains(",") || s.contains("\"") || s.contains("\n")) {
            return "\"" + s.replace("\"", "\"\"") + "\"";
        }
        return s;
    }
}
