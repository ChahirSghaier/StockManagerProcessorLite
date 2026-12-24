package ch.sghaier.mystocky.export.providers;

import ch.sghaier.mystocky.domain.entity.AuditLogJpa;
import ch.sghaier.mystocky.export.dto.AuditSearchCriteria;
import ch.sghaier.mystocky.export.dto.ExportType;
import ch.sghaier.mystocky.services.AuditQueryService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.List;

@Component
@RequiredArgsConstructor
public class AuditExportProvider implements ExportDataProvider {

    private final AuditQueryService auditQueryService;

    @Override
    public ExportType supports() {
        return ExportType.AUDIT;
    }

    @Override
    public ExportContext loadData(Object criteria) {
        AuditSearchCriteria casted = criteria instanceof AuditSearchCriteria
                ? (AuditSearchCriteria) criteria
                : new AuditSearchCriteria();

        List<AuditLogJpa> audits = auditQueryService.search(casted);

        return ExportContext.builder()
                .titre("Export Audit")
                .audits(audits)
                .applicationName("myStocky")
                .generatedAt(LocalDateTime.now())
                .build();
    }
}
