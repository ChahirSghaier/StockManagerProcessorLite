package ch.sghaier.mystocky.dto.audit;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record UnitSourceAudit(
    String sourceName,
    AuditSummary summary,
    HealthStatus health,
    List<String> warnings,
    List<UnitAuditEntry> details
) {}
